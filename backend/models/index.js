import mongoose from 'mongoose';
import User from './User.js';
import ConnectEvent from './ConnectEvent.js';
import Report from './Report.js';
import Group from './Group.js';
import Notification from './Notification.js';
import Comment from './Comment.js';
import Feedback from './Feedback.js';
import ErrorReport from './ErrorReport.js';

// Joining and leaving are atomic pipeline updates (services/attendance.js). Safe,
// because no update is ever taken from a request: every pipeline is written in code.
mongoose.set('updatePipeline', true);

export { User, ConnectEvent, Report, Group, Notification, Comment, Feedback, ErrorReport };
