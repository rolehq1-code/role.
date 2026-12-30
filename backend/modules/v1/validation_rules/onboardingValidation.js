import Joi from "joi";
import constant from "../../../config/constant.js";
import { email, fullName, otp, uploadFileType, uploadRef } from "./commonValidation.js";

// Upload for one step. files: what Cloudinary answered for each file the browser uploaded (config/directUpload.js);
// without it, form-data with the files in "files" (when Cloudinary isn't set up).
// doc_type: institution only (ID card / bonafide letter / graduation certificate).
// business_type: company_registration of a registered company (OPC / Pvt Ltd / LLP). Both checked in the module
const documentSchema = Joi.object({
  doc_type: Joi.string().valid(...constant.INSTITUTION_DOC_TYPES),
  business_type: Joi.string().valid(...Object.keys(constant.BUSINESS_TYPES)),
  files: Joi.array().items(uploadRef).min(1).max(Math.max(...Object.values(constant.UPLOAD_STEPS).map((r) => r.maxFiles))),
});

// Upload, step 1: the type of one file the browser will upload for this step (checked against the step in the module)
const documentSignatureSchema = Joi.object({
  file_type: uploadFileType([...new Set(Object.values(constant.UPLOAD_STEPS).flatMap((r) => r.types)), "jpeg"]),
});

// Job seeker "Pick your type"
const candidateTypeSchema = Joi.object({
  candidate_type: Joi.string().valid(...constant.CANDIDATE_TYPES).required(),
});

// Recruiter "Verify your company: Choose type"
const companyTypeSchema = Joi.object({
  company_type: Joi.string().valid(...constant.COMPANY_TYPES).required(),
});

// "Identity verification", back from DigiLocker: the session /identity/start answered (signed, checked in the module)
const identityCompleteSchema = Joi.object({
  session: Joi.string().trim().max(256).pattern(/^\d+\.\d+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/).required(),
});

// Freelancer "Client attestation": the client's name and email
const clientAttestationSchema = Joi.object({
  client_name: fullName.required(),
  client_email: email.required(),
});

// The client's answer page (public): the token from the emailed link, and yes / no
const attestationToken = Joi.string().trim().max(256).pattern(/^\d+\.\d+\.[A-Za-z0-9_-]+$/);
const attestationLinkSchema = Joi.object({
  token: attestationToken.required(),
});
const attestationAnswerSchema = Joi.object({
  token: attestationToken.required(),
  answer: Joi.string().valid("yes", "no").required(),
});

// Founder "Domain live", e.g. yourcompany.com (no https://, no path)
const domainSchema = Joi.object({
  domain: Joi.string().trim().lowercase().max(253)
    .pattern(/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/)
    .required()
    .messages({ "string.pattern.base": "{#label} must look like yourcompany.com" }),
});

// Founder "Work email": send the code, then confirm it
const workEmailSchema = Joi.object({
  work_email: email.required(),
});

const workEmailVerifySchema = Joi.object({
  work_email: email.required(),
  otp: otp.required(),
});

export default {
  documentSchema,
  documentSignatureSchema,
  candidateTypeSchema,
  companyTypeSchema,
  identityCompleteSchema,
  clientAttestationSchema,
  attestationLinkSchema,
  attestationAnswerSchema,
  domainSchema,
  workEmailSchema,
  workEmailVerifySchema,
};
