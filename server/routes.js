import {Router} from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {auth,allow,tenantId} from './middleware.js';
import {User,Tenant,Item,Movement,Alert,Audit} from './models.js';
const r=Router();
const secret=()=>process.env.JWT_SECRET||'dev_secret_change_me';
const token=u=>jwt.sign({id:u._id},secret(),{expiresIn:'7d'});
const safe=u=>({id:u._id,name:u.name,email:u.email,role:u.role,tenant:u.tenant});
r.post('/auth/register',async(req,res)=>{
 try{
  const {name,email,password,workspace}=req.body;
  if(!name||!email||!password||password.length<6)return res.status(400).json({message:'Name, email and password (6+ chars) are required'});
  if(await User.findOne({email}))return res.status(409).json({message:'Email already registered'});
  const user=await User.create({name,email,password:await bcrypt.hash(password,10),role:'Owner'});
  const tenant=await Tenant.create({name:workspace||`${name}'s Workspace`,owner:user._id});
  user.tenant=tenant._id;await user.save();
  res.status(201).json({token:token(user),user:safe(user)});
 }catch(e){res.status(500).json({message:e.message});}
});
r.post('/auth/login',async(req,res)=>{
 const u=await User.findOne({email:(req.body.email||'').toLowerCase()});
 if(!u||!await bcrypt.compare(req.body.password||'',u.password))return res.status(401).json({message:'Incorrect email or password'});
 res.json({token:token(u),user:safe(u)});
});
r.get('/me',auth,(req,res)=>res.json(safe(req.user)));
r.get('/items',auth,async(req,res)=>res.json(await Item.find({tenant:tenantId(req),archived:false}).sort({createdAt:-1})));
r.post('/items',auth,allow('Owner','Manager'),async(req,res)=>{
 try{const {name,sku,category,quantity=0,lowStockThreshold=5}=req.body;if(!name||!sku)return res.status(400).json({message:'Name and SKU are required'});
 const item=await Item.create({tenant:tenantId(req),name,sku,category,quantity:Number(quantity),lowStockThreshold:Number(lowStockThreshold)});
 if(item.quantity<=item.lowStockThreshold)await syncAlert(item);
 res.status(201).json(item);}catch(e){res.status(400).json({message:e.code===11000?'SKU already exists in this workspace':e.message});}
});
r.put('/items/:id',auth,allow('Owner','Manager'),async(req,res)=>{
 const item=await Item.findOneAndUpdate({_id:req.params.id,tenant:tenantId(req),archived:false},{$set:{name:req.body.name,sku:req.body.sku,category:req.body.category,lowStockThreshold:req.body.lowStockThreshold}},{new:true,runValidators:true});
 if(!item)return res.status(404).json({message:'Item not found'});res.json(item);
});
r.delete('/items/:id',auth,allow('Owner','Manager'),async(req,res)=>{
 const item=await Item.findOneAndUpdate({_id:req.params.id,tenant:tenantId(req),archived:false},{$set:{archived:true}},{new:true});
 if(!item)return res.status(404).json({message:'Item not found'});res.json({message:'Item archived'});
});
async function syncAlert(item){
 const low=item.quantity<=item.lowStockThreshold;
 if(low){await Alert.updateOne({tenant:item.tenant,item:item._id,status:'active'},{$setOnInsert:{tenant:item.tenant,item:item._id,message:`${item.name} is running low (${item.quantity} left)`}},{upsert:true});}
 else await Alert.updateMany({tenant:item.tenant,item:item._id,status:'active'},{$set:{status:'recovered'}});
}
r.post('/stock/:id',auth,allow('Owner','Manager','Staff'),async(req,res)=>{
 try{
  const {type,quantity,reason='',idempotencyKey}=req.body;
  if(!['IN','OUT','RETURN','ADJUSTMENT'].includes(type)||!Number.isInteger(Number(quantity))||Number(quantity)<1||!idempotencyKey)return res.status(400).json({message:'Valid type, positive whole quantity and idempotency key required'});
  const prior=await Movement.findOne({tenant:tenantId(req),idempotencyKey});if(prior)return res.json(prior);
  const item=await Item.findOne({_id:req.params.id,tenant:tenantId(req),archived:false});if(!item)return res.status(404).json({message:'Item not found'});
  const before=item.quantity,qty=Number(quantity);
  const after=type==='IN'||type==='RETURN'?before+qty:type==='OUT'?before-qty:qty;
  if(after<0)return res.status(400).json({message:'Insufficient stock: negative stock is not allowed'});
  item.quantity=after;await item.save();
  const movement=await Movement.create({tenant:tenantId(req),item:item._id,type,quantity:qty,before,after,reason,idempotencyKey});
  await syncAlert(item);
  res.status(201).json(movement);
 }catch(e){res.status(400).json({message:e.code===11000?'This stock request was already processed':e.message});}
});
r.get('/movements',auth,async(req,res)=>{
 const filter={tenant:tenantId(req)};res.json(await Movement.find(filter).populate('item','name sku').sort({createdAt:-1}).limit(200));
});
r.get('/alerts',auth,async(req,res)=>res.json(await Alert.find({tenant:tenantId(req)}).populate('item','name sku').sort({createdAt:-1})));
r.get('/reports/summary',auth,async(req,res)=>{
 const t=tenantId(req);const [items,moves,alerts]=await Promise.all([Item.find({tenant:t,archived:false}),Movement.countDocuments({tenant:t}),Alert.countDocuments({tenant:t,status:'active'})]);
 res.json({totalItems:items.length,totalUnits:items.reduce((s,i)=>s+i.quantity,0),lowStock:items.filter(i=>i.quantity<=i.lowStockThreshold).length,activeAlerts:alerts,totalMovements:moves});
});
r.get('/reports/export',auth,async(req,res)=>{
 const items=await Item.find({tenant:tenantId(req),archived:false});
 const rows=[['Name','SKU','Category','Quantity','Low Stock Threshold'],...items.map(i=>[i.name,i.sku,i.category,i.quantity,i.lowStockThreshold])];
 const csv=rows.map(row=>row.map(v=>`"${String(v??'').replaceAll('"','""')}"`).join(',')).join('\n');
 res.setHeader('Content-Type','text/csv');res.setHeader('Content-Disposition','attachment; filename="inventory-report.csv"');res.send(csv);
});
r.get('/team',auth,allow('Owner','Manager'),async(req,res)=>res.json(await User.find({tenant:tenantId(req)}).select('name email role createdAt')));
r.post('/team/invite',auth,allow('Owner'),async(req,res)=>{
 const {name,email,password,role='Staff'}=req.body;
 if(!['Manager','Staff','Viewer'].includes(role))return res.status(400).json({message:'Invalid team role'});
 if(await User.findOne({email}))return res.status(409).json({message:'Email already exists'});
 const u=await User.create({name,email,password:await bcrypt.hash(password||'Welcome123',10),role,tenant:tenantId(req)});
 res.status(201).json({id:u._id,name:u.name,email:u.email,role:u.role,temporaryPassword:password||'Welcome123'});
});
r.get('/subscription',auth,async(req,res)=>res.json(await Tenant.findById(tenantId(req)).select('name plan status createdAt')));
r.get('/admin/tenants',auth,allow('SuperAdmin'),async(req,res)=>res.json(await Tenant.find().populate('owner','name email')));
r.patch('/admin/tenants/:id/status',auth,allow('SuperAdmin'),async(req,res)=>{
 const {status,reason}=req.body;if(!['active','suspended'].includes(status)||!reason)return res.status(400).json({message:'Status and reason required'});
 const t=await Tenant.findByIdAndUpdate(req.params.id,{status},{new:true});if(!t)return res.status(404).json({message:'Tenant not found'});
 await Audit.create({actor:req.user._id,tenant:t._id,action:`tenant_${status}`,target:String(t._id),reason});res.json(t);
});
export default r;
