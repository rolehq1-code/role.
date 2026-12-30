import Joi from "joi";
import constant from "../../../config/constant.js";
import { uploadFileType, uploadRef } from "./commonValidation.js";

const { CHAT } = constant;
const id = Joi.number().integer().min(0);

// A page of a thread: older than `before`, or newer than `after` (polling)
const messagesSchema = Joi.object({
  before: id,
  after: id,
}).oxor("before", "after");

// A text, or (job seekers) their resume
const sendMessageSchema = Joi.object({
  text: Joi.string().trim().min(1).max(CHAT.TEXT),
  resume: Joi.boolean().valid(true),
}).xor("text", "resume");

const markReadSchema = Joi.object({
  message_id: id.required(),
});

// Send a file, step 1: the type of the file the browser will upload to Cloudinary (config/directUpload.js)
const fileSignatureSchema = Joi.object({
  file_type: uploadFileType([...CHAT.FILE_TYPES, "jpeg"]),
});

// Step 2: what Cloudinary answered; without it, form-data "file"
const sendFileSchema = Joi.object({
  file: uploadRef,
});

export default {
  messagesSchema,
  sendMessageSchema,
  markReadSchema,
  fileSignatureSchema,
  sendFileSchema,
};
