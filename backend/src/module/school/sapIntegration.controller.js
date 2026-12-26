import mongoose from "mongoose";
import { schoolFinanceTransactionModel } from "../../../models/school/schoolFinanceTransaction.model.js";
import { sapExportModel } from "../../../models/school/sapExport.model.js";
const required=["SAP_SERVICE_LAYER_URL","SAP_COMPANY_DB","SAP_USERNAME","SAP_PASSWORD","SAP_CLEARING_ACCOUNT_CODE","SAP_INCOME_ACCOUNT_CODE","SAP_EXPENSE_ACCOUNT_CODE"];
const configured=()=>required.every(k=>String(process.env[k]||"").trim());
const baseUrl=()=>{const u=String(process.env.SAP_SERVICE_LAYER_URL||"").trim().replace(/\/+$/,"");return !u?"":/\/b1s\/v[12]$/i.test(u)?u:u+"/b1s/v2";};
const message=e=>String(e?.message||"SAP request failed").slice(0,500);
async function login(){
 if(!configured()){const e=new Error("SAP is not configured. Add the required SAP_* values to the school backend .env file.");e.status=503;throw e;}
 const r=await fetch(baseUrl()+"/Login",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({CompanyDB:process.env.SAP_COMPANY_DB,UserName:process.env.SAP_USERNAME,Password:process.env.SAP_PASSWORD}),signal:AbortSignal.timeout(15000)});
 if(!r.ok){const e=new Error("SAP login failed (HTTP "+r.status+"): "+(await r.text()).slice(0,300));e.status=502;throw e;}
 const cookies=r.headers.getSetCookie?.()||[r.headers.get("set-cookie")||""],cookie=cookies.map(x=>x.split(";")[0]).filter(Boolean).join("; ");
 if(!cookie){const e=new Error("SAP login succeeded but returned no session cookie.");e.status=502;throw e;} return cookie;
}
export const getSapStatus=async(_req,res)=>{let syncedCount=0,exports=[];try{[syncedCount,exports]=await Promise.all([sapExportModel.countDocuments({status:"synced"}),sapExportModel.find().select("transaction status sapEntryNumber error syncedAt").sort({updatedAt:-1}).limit(2000).lean()]);}catch{}return res.json({provider:"SAP Business One Service Layer",configured:configured(),connected:false,syncedCount,exports:exports.map(x=>({transactionId:String(x.transaction),status:x.status,sapEntryNumber:x.sapEntryNumber,error:x.error,syncedAt:x.syncedAt})),missingSettings:required.filter(k=>!String(process.env[k]||"").trim())});};
export const testSapConnection=async(_req,res)=>{let cookie;try{cookie=await login();return res.json({connected:true,provider:"SAP Business One Service Layer",message:"SAP login succeeded."});}catch(e){return res.status(e.status||502).json({message:message(e)});}finally{if(cookie)await fetch(baseUrl()+"/Logout",{method:"POST",headers:{Cookie:cookie},signal:AbortSignal.timeout(5000)}).catch(()=>{});}};
export const exportTransactionsToSap=async(req,res)=>{
 const ids=Array.isArray(req.body?.transactionIds)?[...new Set(req.body.transactionIds.map(String))]:[];
 if(!ids.length||ids.length>100||ids.some(id=>!mongoose.Types.ObjectId.isValid(id)))return res.status(400).json({message:"Select between 1 and 100 valid finance transactions."});
 let cookie;try{cookie=await login();}catch(e){return res.status(e.status||502).json({message:message(e)});}
 const txs=await schoolFinanceTransactionModel.find({_id:{$in:ids},status:"posted"}).lean();
 if(txs.length!==ids.length)return res.status(400).json({message:"One or more transactions are missing or not posted."});
 const results=[];
 for(const tx of txs){let log;try{
  const existing=await sapExportModel.findOne({transaction:tx._id});if(existing?.status==="synced"){results.push({transactionId:String(tx._id),reference:tx.reference,status:"synced",message:"Already exported; skipped."});continue;}
  log=await sapExportModel.findOneAndUpdate({transaction:tx._id},{$set:{status:"pending",error:"",sapEntryNumber:null}},{new:true,upsert:true,setDefaultsOnInsert:true});
  const amount=Number(tx.amount.toFixed(2)),income=tx.kind==="income",clearing=String(process.env.SAP_CLEARING_ACCOUNT_CODE).trim();
  const lines=income?[{AccountCode:clearing,Debit:amount,Credit:0},{AccountCode:String(process.env.SAP_INCOME_ACCOUNT_CODE).trim(),Debit:0,Credit:amount}]:[{AccountCode:String(process.env.SAP_EXPENSE_ACCOUNT_CODE).trim(),Debit:amount,Credit:0},{AccountCode:clearing,Debit:0,Credit:amount}];
  const r=await fetch(baseUrl()+"/JournalEntries",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json",Cookie:cookie},body:JSON.stringify({ReferenceDate:new Date(tx.date).toISOString().slice(0,10),Memo:("School "+tx.kind+": "+tx.category+" - "+tx.description).slice(0,254),Reference:tx.reference.slice(0,100),JournalEntryLines:lines}),signal:AbortSignal.timeout(20000)});
  const body=await r.json().catch(()=>({}));if(!r.ok)throw new Error("SAP rejected "+tx.reference+" (HTTP "+r.status+"): "+JSON.stringify(body).slice(0,350));
  const num=Number(body.JdtNum??body.Number??body.TransId);await sapExportModel.updateOne({_id:log._id},{$set:{status:"synced",sapEntryNumber:Number.isFinite(num)?num:null,syncedAt:new Date(),error:""}});
  results.push({transactionId:String(tx._id),reference:tx.reference,status:"synced",sapEntryNumber:Number.isFinite(num)?num:null});
 }catch(e){if(log?._id)await sapExportModel.updateOne({_id:log._id},{$set:{status:"failed",error:message(e)}}).catch(()=>{});results.push({transactionId:String(tx._id),reference:tx.reference,status:"failed",message:message(e)});}}
 const failed=results.filter(x=>x.status==="failed").length;await fetch(baseUrl()+"/Logout",{method:"POST",headers:{Cookie:cookie},signal:AbortSignal.timeout(5000)}).catch(()=>{});return res.status(failed?207:200).json({results,synced:results.filter(x=>x.status==="synced").length,failed});
};
