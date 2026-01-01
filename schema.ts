import mongoose from "mongoose";

const UserSchema = new mongoose.Schema({
  name: { type: String },
  email: { type: String, unique: true },
  password: { type: String },
  role: { type: String, enum: ["teacher", "student"] },
});

const ClassSchema = new mongoose.Schema({
  className: { type: String },
  teacherId: { type: mongoose.Types.ObjectId, ref: "Users" },
  studentIds: [{ type: mongoose.Types.ObjectId, ref: "Users" }],
});

const AttedanceSchema = new mongoose.Schema({
  classId: { type: mongoose.Types.ObjectId },
  studentId: { type: mongoose.Types.ObjectId },
  status: { type: mongoose.Types.ObjectId },
});

export const Users = mongoose.model("Users", UserSchema);
export const Class = mongoose.model("Class", ClassSchema);
export const Attendance = mongoose.model("Attendance", AttedanceSchema);
