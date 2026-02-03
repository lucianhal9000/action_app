require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 4000;

const MONGODB_URI =
  process.env.MONGODB_URI ||
  'mongodb+srv://lucianhal9000_db_user:fkt3HjkDPWCXIBQ2@cluster0.ewlfket.mongodb.net/?appName=Cluster0';

// Middleware
app.use(
  cors({
    origin: ['http://localhost:5173'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  })
);
app.use(express.json());

// Mongoose models
const actionItemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    description: { type: String },
    type: {
      type: String,
      enum: ['REMINDER', 'EMAIL', 'CALENDAR_INVITE', 'PRIORITIZE'],
      required: true,
    },
    status: {
      type: String,
      enum: ['PENDING', 'SCHEDULED', 'COMPLETED', 'CANCELLED'],
      default: 'PENDING',
    },
    priority: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH'],
      default: 'MEDIUM',
    },
    dueAt: { type: Date },
    email: {
      to: String,
      subject: String,
      body: String,
      sendAt: Date,
    },
    calendar: {
      startAt: Date,
      endAt: Date,
      attendees: [String],
      location: String,
    },
  },
  {
    timestamps: true,
  }
);

const ActionItem = mongoose.model('ActionItem', actionItemSchema);

// Email transport (configure via environment variables)
let emailTransport = null;
if (process.env.SMTP_HOST && process.env.SMTP_PORT && process.env.SMTP_USER && process.env.SMTP_PASS) {
  emailTransport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    secure: process.env.SMTP_SECURE === 'true', // true for 465, false for others
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

async function sendEmailIfConfigured({ to, subject, text }) {
  if (!emailTransport) {
    console.log('[email] Transport not configured. Would have sent email to:', to);
    console.log('Subject:', subject);
    console.log('Body:', text);
    return { sent: false, reason: 'transport_not_configured' };
  }

  const from = process.env.SMTP_FROM || process.env.SMTP_USER;

  try {
    const info = await emailTransport.sendMail({
      from,
      to,
      subject,
      text,
    });
    console.log('[email] Sent message %s to %s', info.messageId, to);
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.error('[email] Failed to send', err);
    return { sent: false, reason: 'send_failed' };
  }
}

// Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// List with optional filters
app.get('/api/action-items', async (req, res) => {
  try {
    const { status, type, priority, search } = req.query;
    const filter = {};

    if (status) filter.status = status;
    if (type) filter.type = type;
    if (priority) filter.priority = priority;
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    const items = await ActionItem.find(filter).sort({ dueAt: 1, createdAt: -1 });
    res.json(items);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch action items' });
  }
});

// Get single
app.get('/api/action-items/:id', async (req, res) => {
  try {
    const item = await ActionItem.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Action item not found' });
    }
    res.json(item);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch action item' });
  }
});

// Create
app.post('/api/action-items', async (req, res) => {
  try {
    const payload = req.body;

    // If this is an email action, validate minimal fields and send immediately
    if (payload.type === 'EMAIL') {
      const to = payload.email?.to;
      if (!to) {
        return res.status(400).json({ error: 'Email "to" address is required for EMAIL actions' });
      }

      const subject = payload.email?.subject || payload.title || 'Action item email';
      const text =
        payload.email?.body ||
        payload.description ||
        'This is an email generated from your action item.';

      const result = await sendEmailIfConfigured({ to, subject, text });

      // Store basic email metadata and mark as COMPLETED if sent
      payload.email = {
        to,
        subject,
        body: text,
        sendAt: new Date(),
      };

      if (result.sent) {
        payload.status = 'COMPLETED';
      }
    }

    const item = new ActionItem(payload);
    await item.save();
    res.status(201).json(item);
  } catch (err) {
    console.error(err);
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: 'Failed to create action item' });
  }
});

// Update
app.put('/api/action-items/:id', async (req, res) => {
  try {
    const payload = req.body;
    const item = await ActionItem.findByIdAndUpdate(req.params.id, payload, {
      new: true,
      runValidators: true,
    });
    if (!item) {
      return res.status(404).json({ error: 'Action item not found' });
    }
    res.json(item);
  } catch (err) {
    console.error(err);
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: 'Failed to update action item' });
  }
});

// Update status only
app.patch('/api/action-items/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    if (!status) {
      return res.status(400).json({ error: 'Status is required' });
    }
    const item = await ActionItem.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    );
    if (!item) {
      return res.status(404).json({ error: 'Action item not found' });
    }
    res.json(item);
  } catch (err) {
    console.error(err);
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: 'Failed to update status' });
  }
});

// Delete
app.delete('/api/action-items/:id', async (req, res) => {
  try {
    const item = await ActionItem.findByIdAndDelete(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Action item not found' });
    }
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete action item' });
  }
});

// Connect to MongoDB and start server
mongoose
  .connect(MONGODB_URI, {
    serverSelectionTimeoutMS: 5000,
  })
  .then(() => {
    console.log('Connected to MongoDB');
    app.listen(PORT, () => {
      console.log(`Server listening on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to connect to MongoDB', err);
    process.exit(1);
  });

