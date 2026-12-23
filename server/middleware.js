import jwt from 'jsonwebtoken';
import {User,Tenant} from './models.js';
export async function auth(req,res,next){
 try{
  const token=(req.headers.authorization||'').replace(/^Bearer /,'');
  if(!token) return res.status(401).json({message:'Please sign in'});
  const data=jwt.verify(token,process.env.JWT_SECRET||'dev_secret_change_me');
  req.user=await User.findById(data.id).select('-password');
  if(!req.user) return res.status(401).json({message:'Account not found'});
  if(req.user.tenant){const t=await Tenant.findById(req.user.tenant);if(!t||t.status!=='active')return res.status(403).json({message:'Workspace is suspended'});}
  next();
 }catch(e){res.status(401).json({message:'Invalid or expired session'});}
}
export const allow=(...roles)=>(req,res,next)=>roles.includes(req.user.role)?next():res.status(403).json({message:'Permission denied'});
export const tenantId=req=>req.user.tenant;
