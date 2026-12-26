import mongoose from "mongoose";
import {schoolStudentModel} from "../../../models/school/schoolStudent.model.js";
import {schoolClinicVisitModel} from "../../../models/school/schoolClinicVisit.model.js";
const fields="firstName lastName admissionNumber classroom";
const populateStudent={path:"student",select:fields,populate:{path:"classroom",select:"name section"}};
export async function getClinicData(_req,res){
 const [students,visits]=await Promise.all([
  schoolStudentModel.find({status:"active"}).select(fields).populate("classroom","name section").sort({firstName:1}).limit(3000).lean(),
  schoolClinicVisitModel.find({visitAt:{$gte:new Date(Date.now()-90*86400000)}}).populate(populateStudent).populate("attendedBy","name employeeId").sort({visitAt:-1}).limit(500).lean()
 ]);
 return res.json({students,visits});
}
export async function recordClinicVisit(req,res){
 const {student,reason,actionTaken="",guardianContacted=false,disposition}=req.body||{};
 if(!mongoose.Types.ObjectId.isValid(String(student||"")))return res.status(400).json({message:"اختاري الطالب من القائمة."});
 if(String(reason||"").trim().length<2||String(reason).trim().length>250)return res.status(400).json({message:"اكتبي سبب الزيارة باختصار (حتى 250 حرفًا)."});
 if(String(actionTaken).trim().length>250)return res.status(400).json({message:"الملاحظة طويلة جدًا."});
 if(!["returned_to_class","sent_home","referred_for_help"].includes(disposition))return res.status(400).json({message:"اختاري نتيجة الزيارة."});
 if(!await schoolStudentModel.exists({_id:student,status:"active"}))return res.status(404).json({message:"الطالب غير موجود أو غير نشط."});
 const visit=await schoolClinicVisitModel.create({student,attendedBy:req.user._id,reason:String(reason).trim(),actionTaken:String(actionTaken).trim(),guardianContacted:guardianContacted===true||guardianContacted==="true",disposition});
 await visit.populate(populateStudent); await visit.populate("attendedBy","name employeeId");
 return res.status(201).json({visit});
}
