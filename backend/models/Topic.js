const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

const pollOptionSchema = new mongoose.Schema({
  text: { type: String, required: true },
  votes: [{ user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, votedAt: { type: Date, default: Date.now } }]
});

const topicSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  poll: {
    question: { type: String },
    options: [pollOptionSchema],
    // Optional expiry date for the poll
    expiryDate: { type: Date },
    // Optional targeting
    target: {
      area: { type: String, trim: true }, // e.g., neighborhood/ward/city area name or code
      audience: { type: String, trim: true } // e.g., residents, commuters, business owners
    }
  },
  comments: [commentSchema],
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Topic', topicSchema);
