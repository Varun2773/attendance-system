import express from "express";
import mongoose from "mongoose";
import {
  AddStudentSchema,
  CreateClassSchema,
  LoginSchema,
  SignupSchema,
  StartAttendanceSchema,
} from "./types";
import { Class, Users, Attendance } from "./schema";
import jwt from "jsonwebtoken";
import { authMiddleware, teacherAuthMiddleware } from "./middleware";
import { WebSocketServer } from "ws";

const app = express();
app.use(express.json());

const wss = new WebSocketServer({
  noServer: true,
});

// Define a specific route for WebSocket
const server = app.listen(3001, () => {
  console.log("app running on port 3001");
});

server.on('upgrade', (request: any, socket: any, head: any) => {
  if (request.url === '/ws') {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  } else {
    socket.destroy(); // Reject WebSocket upgrades on other paths
  }
});

// Handle WebSocket connections
wss.on('connection', (ws) => {
  ws.on('message', (message) => {
    console.log('Received:', message);
    ws.send(`Echo: ${message}`);
  });
});


let activeSession: {
  classId: string;
  startedAt: Date;
  attendance: Record<string, string>;
} | null = null;

app.post("/auth/signup", async (req, res) => {
  const { success, data } = SignupSchema.safeParse(req.body);

  if (!success) {
    return res.status(400).json({
      success: false,
      error: "Invalid request schema",
    });
  }

  const user = await Users.findOne({ email: data.email });

  if (user) {
    return res.status(400).json({
      success: false,
      error: "Email already exists",
    });
  }

  const newUser = await Users.create({
    name: data.name,
    email: data.email,
    role: data.role,
    password: data.password,
  });

  res.status(201).json({
    success: true,
    data: {
      _id: newUser._id,
      name: newUser.name,
      email: newUser.email,
      role: newUser.role,
    },
  });
});

app.post("/auth/login", async (req, res) => {
  const { success, data } = LoginSchema.safeParse(req.body);

  if (!success) {
    return res.status(400).json({
      success: false,
      error: "Invalid request schema",
    });
  }

  const user = await Users.findOne({ email: data.email });

  if (!user) {
    return res.status(400).json({ success: false, error: "User not found" });
  }

  if (!user || user.password !== data.password) {
    return res.status(400).json({
      success: false,
      error: "Invalid email or password",
    });
  }

  const token = jwt.sign(
    { userId: user._id, role: user.role },
    process.env.JWT_PASSWORD!,
  );

  return res.status(200).json({
    success: true,
    data: {
      token: token,
    },
  });
});

app.get("/auth/me", authMiddleware, async (req, res) => {
  const userId = req.userId;
  const role = req.role;

  const user = await Users.findById(userId);

  if (!user) {
    return res.status(400).json({
      message: "students shouldn't allow here",
    });
  }

  return res.status(200).json({
    success: true,
    data: {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
});

app.post("/class", authMiddleware, teacherAuthMiddleware, async (req, res) => {
  const userId = req.userId;
  const { success, data } = CreateClassSchema.safeParse(req.body);

  if (!success) {
    return res.status(400).json({
      success: false,
      error: "Invalid request schema",
    });
  }

  const newClass = await Class.create({
    className: data.className,
    teacherId: userId,
    studentIds: [],
  });

  return res.status(200).json({
    success: true,
    data: {
      _id: newClass._id,
      className: newClass.className,
      teacherId: newClass.teacherId,
      studentIds: newClass.studentIds,
    },
  });
});

app.post(
  "/class/:id/add-student",
  authMiddleware,
  teacherAuthMiddleware,
  async (req, res) => {
    const userId = req.userId;
    const classId = req.params.id;

    const { success, data } = AddStudentSchema.safeParse(req.body);
    if (!success) {
      return res.status(400).json({
        success: false,
        error: "Invalid request schema",
      });
    }

    const classDb = await Class.findOne({ _id: classId });
    if (!classDb) {
      return res.status(404).json({
        success: false,
        error: "Class not found",
      });
    }

    if (classDb.teacherId !== new mongoose.Types.ObjectId(userId)) {
      return res.status(403).json({
        success: false,
        error: "Forbidden, not class teacher",
      });
    }

    const userDb = await Users.findOne({ _id: data.studentId });
    if (!userDb) {
      return res.status(404).json({
        success: false,
        error: "Student not found",
      });
    }

    classDb.studentIds.push(new mongoose.Types.ObjectId(data.studentId));
    await classDb.save();

    return res.status(200).json({
      success: true,
      data: {
        _id: classDb._id,
        className: classDb.className,
        teacherId: classDb.teacherId,
        studentIds: classDb.studentIds,
      },
    });
  },
);

app.get("/class/:id", authMiddleware, async (req, res) => {
  const classId = req.params.id;
  const userId = req.userId;

  const classDb = await Class.findById(classId);

  if (!classDb) {
    return res.status(404).json({
      success: false,
      error: "Class not found",
    });
  }

  if (
    classDb.teacherId === new mongoose.Types.ObjectId(userId) ||
    classDb.studentIds.map((x) => x.toString().includes(userId))
  ) {
    const student = await Users.find({
      _id: classDb.studentIds,
    });
    return res.status(200).json({
      success: true,
      data: {
        _id: classDb._id,
        className: classDb.className,
        teacherId: classDb.teacherId,
        students: student.map((s) => [
          {
            _id: s._id,
            name: s.name,
            email: s.email,
          },
        ]),
      },
    });
  } else {
    return res.status(403).json({});
  }
});

app.get(
  "/students",
  authMiddleware,
  teacherAuthMiddleware,
  async (req, res) => {
    const students = await Users.find({ role: "student" });

    return res.status(200).json({
      success: true,
      data: students.map((s) => [{ _id: s._id, name: s.name, email: s.email }]),
    });
  },
);

app.get("/class/:id/my-attendance", authMiddleware, async (req, res) => {
  const classId = req.params.id;
  const userId = req.userId;

  const attendance = await Attendance.findOne({
    classId: classId,
    studentId: userId,
  });

  if (attendance) {
    return res.status(200).json({
      success: true,
      data: {
        classId: attendance.classId,
        status: "present",
      },
    });
  } else {
    return res.status(200).json({
      success: true,
      data: {
        classId: classId,
        status: "present",
      },
    });
  }
});

app.post(
  "/attendance/start",
  authMiddleware,
  teacherAuthMiddleware,
  async (req, res) => {
    const userId = req.userId;
    const { success, data } = StartAttendanceSchema.safeParse(req.body);

    if (!success) {
      return res.status(400).json({
        success: false,
        error: "Invalid request schema",
      });
    }

    const classDb = await Class.findOne({
      classId: data.classId,
    });
    if (!classDb || classDb.teacherId !== new mongoose.Types.ObjectId(userId)) {
      return res.status(403).json({
        success: false,
        error: "Forbidden, not class teacher",
      });
    }
    activeSession = {
      classId: classDb._id.toString(),
      startedAt: new Date(),
      attendance: {},
    };

    return res.status(200).json({
      success: true,
      data: {
        classId: classDb._id,
        startedAt: new Date(),
      },
    });
  },
);


try {
  console.log(process.env.MONGO_URL!);
  await mongoose.connect(process.env.MONGO_URL!);
  console.log("mongoDB connected...");
} catch (error) {
  console.error("mongoDB failed...");
}
