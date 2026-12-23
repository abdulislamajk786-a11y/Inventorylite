import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import morgan from 'morgan';
import dotenv from 'dotenv';
import path from 'path';
import {fileURLToPath} from 'url';
import api from './routes.js';
dotenv.config();
const app=express();
app.use(cors({origin:true,credentials:true}));
app.use(express.json({limit:'1mb'}));
app.use(morgan('dev'));
app.get('/api/health',(req,res)=>res.json({status:'ok',app:'Inventory Lite'}));
app.use('/api',api);
const __dirname=path.dirname(fileURLToPath(import.meta.url));
if(process.env.NODE_ENV==='production'){
  const dist=path.join(__dirname,'../dist');
  app.use(express.static(dist));
  app.get('*',(req,res)=>res.sendFile(path.join(dist,'index.html')));
}
const port=process.env.PORT||5000;
mongoose.connect(process.env.MONGO_URI||'mongodb://127.0.0.1:27017/inventory_lite')
 .then(()=>app.listen(port,()=>console.log(`Inventory Lite running on ${port}`)))
 .catch(err=>{console.error('MongoDB connection failed:',err.message);process.exit(1)});
