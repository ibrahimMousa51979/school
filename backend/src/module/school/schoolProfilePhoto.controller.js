import mongoose from "mongoose";
import { schoolProfilePhotoModel } from "../../../models/school/schoolProfilePhoto.model.js";
import { schoolStudentModel } from "../../../models/school/schoolStudent.model.js";
import { schoolGuardianModel } from "../../../models/school/schoolGuardian.model.js";
import { userModel } from "../../../models/user/user.model.js";
const leaders=["admin","school_admin","vice_principal"];
const staff=["admin","school_admin","vice_principal","teacher","supervisor","floor_supervisor","transport_manager","bus_supervisor","driver","accountant","accounting_manager","receptionist","security","cleaner","nurse"];
const error=(res,message,status=400)=>res.status(status).json({message});
const isId=(id)=>mongoose.Types.ObjectId.isValid(String(id||""));
function decodePhoto(value){
 const match=String(value||"").match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/);
 if(!match)throw new Error("Choose a JPEG, PNG, or WebP image.");
 const data=Buffer.from(match[2],"base64");
 if(!data.length||data.length>1024*1024)throw new Error("Profile photos must be 1 MB or smaller.");
 const valid=match[1]==="image/jpeg"?data[0]===0xff&&data[1]===0xd8&&data[2]===0xff:match[1]==="image/png"?data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):data.toString("ascii",0,4)==="RIFF"&&data.toString("ascii",8,12)==="WEBP";
 if(!valid)throw new Error("The image content does not match its file type.");
 return {contentType:match[1],data};
}
function sendPhoto(res,photo){if(!photo)return error(res,"Profile photo not found.",404);res.set({"Content-Type":photo.contentType,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"});return res.send(photo.data);}
export const getUserPhoto=async(req,res)=>{if(!isId(req.params.id))return error(res,"Invalid user ID.");if(String(req.user._id)!==req.params.id&&!leaders.includes(req.user.role))return error(res,"You cannot view this profile photo.",403);const photo=await schoolProfilePhotoModel.findOne({ownerType:"user",ownerId:req.params.id}).lean();return sendPhoto(res,photo);};
export const uploadOwnPhoto=async(req,res)=>{try{const photo=decodePhoto(req.body?.photoData);await schoolProfilePhotoModel.findOneAndUpdate({ownerType:"user",ownerId:req.user._id},{$set:photo},{upsert:true,new:true,setDefaultsOnInsert:true});return res.json({message:"Profile photo saved."});}catch(e){return error(res,e.message||"Unable to save photo.");}};
export const getStudentPhoto=async(req,res)=>{if(!isId(req.params.id))return error(res,"Invalid student ID.");if(req.user.role==="parent"){const linked=await schoolGuardianModel.exists({user:req.user._id,students:req.params.id});if(!linked)return error(res,"You cannot view this student photo.",403);}else if(!staff.includes(req.user.role))return error(res,"You cannot view this student photo.",403);const photo=await schoolProfilePhotoModel.findOne({ownerType:"student",ownerId:req.params.id}).lean();return sendPhoto(res,photo);};
export const uploadStudentPhoto=async(req,res)=>{try{if(!isId(req.params.id))return error(res,"Invalid student ID.");if(!await schoolStudentModel.exists({_id:req.params.id}))return error(res,"Student not found.",404);const photo=decodePhoto(req.body?.photoData);await schoolProfilePhotoModel.findOneAndUpdate({ownerType:"student",ownerId:req.params.id},{$set:photo},{upsert:true,new:true,setDefaultsOnInsert:true});return res.json({message:"Student photo saved."});}catch(e){return error(res,e.message||"Unable to save photo.");}};
