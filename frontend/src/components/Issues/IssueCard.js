import React, { useState, useEffect } from 'react';
import { MapPin, Clock, User, MessageCircle, ThumbsUp, ThumbsDown, Send, X, Trash2 } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';

const IssueCard = ({ issue, onStatusChange, showActions = false, onUpdate, onDelete }) => {
  const { user } = useAuth();
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [isVoting, setIsVoting] = useState(false);
  const [userVote, setUserVote] = useState(null);
  const [upvotes, setUpvotes] = useState(issue.upvotes?.length || 0);
  const [downvotes, setDownvotes] = useState(issue.downvotes?.length || 0);

  // Check if user has voted
  useEffect(() => {
    if (issue.upvotes?.includes(user?._id)) {
      setUserVote('upvote');
    } else if (issue.downvotes?.includes(user?._id)) {
      setUserVote('downvote');
    }
  }, [issue, user]);

  const getPriorityBandStyle = (band) => {
    switch (band) {
      case 'high':   return 'bg-red-100    text-red-700    border-red-300';
      case 'medium': return 'bg-orange-100 text-orange-700 border-orange-300';
      case 'low':    return 'bg-green-100  text-green-700  border-green-300';
      default:       return 'bg-gray-100   text-gray-600   border-gray-300';
    }
  };

  const getPriorityColor = (priority) => {
    switch (priority) {
      case 'High':
        return 'bg-danger-100 text-danger-800 border-danger-200';
      case 'Medium':
        return 'bg-warning-100 text-warning-800 border-warning-200';
      case 'Low':
        return 'bg-success-100 text-success-800 border-success-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Open':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'In Progress':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'Resolved':
        return 'bg-green-100 text-green-800 border-green-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getCategoryIcon = (category) => {
    switch (category) {
      case 'Infrastructure':
        return '🏗️';
      case 'Safety':
        return '🛡️';
      case 'Environment':
        return '🌱';
      case 'Transportation':
        return '🚗';
      case 'Utilities':
        return '⚡';
      default:
        return '📋';
    }
  };

  const fetchComments = async () => {
    try {
      const response = await api.get(`/issues/${issue._id}/comments`);
      if (response.data.success) {
        setComments(response.data.data.comments);
      }
    } catch (error) {
      console.error('Error fetching comments:', error);
      toast.error('Failed to load comments');
    }
  };

  const handleVote = async (voteType) => {
    if (!user) {
      toast.error('Please login to vote');
      return;
    }

    setIsVoting(true);
    try {
      const response = await api.post(`/issues/${issue._id}/vote`, { voteType });
      if (response.data.success) {
        setUpvotes(response.data.data.upvotes);
        setDownvotes(response.data.data.downvotes);
        setUserVote(response.data.data.userVote);
        toast.success(`${voteType} recorded successfully`);
        
        // Update parent component
        if (onUpdate) {
          onUpdate();
        }
      }
    } catch (error) {
      console.error('Error voting:', error);
      const message = error.response?.data?.message || 'Failed to record vote';
      toast.error(message);
    } finally {
      setIsVoting(false);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!user) {
      toast.error('Please login to comment');
      return;
    }

    if (!newComment.trim()) {
      toast.error('Please enter a comment');
      return;
    }

    setIsSubmittingComment(true);
    try {
      const response = await api.post(`/issues/${issue._id}/comments`, {
        text: newComment.trim()
      });
      
      if (response.data.success) {
        setComments(prev => [...prev, response.data.data.comment]);
        setNewComment('');
        toast.success('Comment added successfully');
        
        // Update parent component
        if (onUpdate) {
          onUpdate();
        }
      }
    } catch (error) {
      console.error('Error adding comment:', error);
      const message = error.response?.data?.message || 'Failed to add comment';
      toast.error(message);
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const toggleComments = () => {
    if (!showComments) {
      fetchComments();
    }
    setShowComments(!showComments);
  };

  return (
    <div className="bg-white rounded-lg shadow-md border border-gray-200 hover:shadow-lg transition-shadow duration-200">
      {/* Header */}
      <div className="p-4 border-b border-gray-100">
        <div className="flex items-start justify-between mb-2">
          <h3 className="text-lg font-semibold text-gray-900 line-clamp-2">
            {issue.title}
          </h3>
          <div className="flex items-center space-x-2 ml-2">
            {issue.priorityBand && (
              <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold border ${getPriorityBandStyle(issue.priorityBand)}`}>
                {issue.priorityBand.charAt(0).toUpperCase() + issue.priorityBand.slice(1)}
                {issue.mlPriorityScore != null && ` · ${issue.mlPriorityScore}`}
              </span>
            )}
            <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium border ${getStatusColor(issue.status)}`}>
              {issue.status}
            </span>
          </div>
        </div>
        
        <div className="flex items-center text-sm text-gray-500 mb-2">
          <span className="mr-2">{getCategoryIcon(issue.category)} {issue.category}</span>
          <span className="mx-2">•</span>
          <Clock className="h-4 w-4 mr-1" />
          <span>{formatDistanceToNow(new Date(issue.createdAt), { addSuffix: true })}</span>
        </div>

        {issue.location?.address && (
          <div className="flex items-center text-sm text-gray-500">
            <MapPin className="h-4 w-4 mr-1" />
            <span className="truncate">{issue.location.address}</span>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-4">
        <p className="text-gray-700 text-sm line-clamp-3 mb-3">
          {issue.description}
        </p>

        {/* Reporter Info */}
        <div className="flex items-center text-sm text-gray-500 mb-3">
          <User className="h-4 w-4 mr-1" />
          <span>
            Reported by{' '}
            {issue.reportedBy?.profile?.firstName && issue.reportedBy?.profile?.lastName
              ? `${issue.reportedBy.profile.firstName} ${issue.reportedBy.profile.lastName}`
              : issue.reportedBy?.username || 'Anonymous'}
          </span>
        </div>

        {/* Interactive Stats */}
        <div className="flex items-center justify-between text-sm text-gray-500">
          <div className="flex items-center space-x-4">
            <button
              onClick={toggleComments}
              className="flex items-center hover:text-blue-600 transition-colors"
            >
              <MessageCircle className="h-4 w-4 mr-1" />
              <span>{comments.length || issue.comments?.length || 0} comments</span>
            </button>
            
            <button
              onClick={() => handleVote('upvote')}
              disabled={isVoting}
              className={`flex items-center transition-colors ${
                userVote === 'upvote' 
                  ? 'text-green-600' 
                  : 'hover:text-green-600'
              }`}
            >
              <ThumbsUp className="h-4 w-4 mr-1" />
              <span>{upvotes}</span>
            </button>
            
            <button
              onClick={() => handleVote('downvote')}
              disabled={isVoting}
              className={`flex items-center transition-colors ${
                userVote === 'downvote' 
                  ? 'text-red-600' 
                  : 'hover:text-red-600'
              }`}
            >
              <ThumbsDown className="h-4 w-4 mr-1" />
              <span>{downvotes}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Comments Section */}
      {showComments && (
        <div className="border-t border-gray-100 p-4">
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-medium text-gray-900">Comments</h4>
            <button
              onClick={() => setShowComments(false)}
              className="text-gray-400 hover:text-gray-600"
            >
              <X size={16} />
            </button>
          </div>

          {/* Add Comment Form */}
          <form onSubmit={handleAddComment} className="mb-4">
            <div className="flex gap-2">
              <input
                type="text"
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Add a comment..."
                className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={isSubmittingComment}
              />
              <button
                type="submit"
                disabled={isSubmittingComment || !newComment.trim()}
                className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
              >
                {isSubmittingComment ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                ) : (
                  <Send size={16} />
                )}
              </button>
            </div>
          </form>

          {/* Comments List */}
          <div className="space-y-3 max-h-60 overflow-y-auto">
            {comments.length === 0 ? (
              <p className="text-gray-500 text-sm text-center py-4">No comments yet. Be the first to comment!</p>
            ) : (
              comments.map((comment) => (
                <div key={comment._id} className="bg-gray-50 rounded-lg p-3">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center mb-1">
                        <span className="font-medium text-sm text-gray-900">
                          {comment.user?.profile?.firstName && comment.user?.profile?.lastName
                            ? `${comment.user.profile.firstName} ${comment.user.profile.lastName}`
                            : comment.user?.username || 'Anonymous'}
                        </span>
                        <span className="text-xs text-gray-500 ml-2">
                          {formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}
                        </span>
                      </div>
                      <p className="text-sm text-gray-700">{comment.text}</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Admin Actions */}
      {showActions && (
        <div className="px-4 pb-4 border-t border-gray-100 pt-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-500">Admin Actions:</span>
            <div className="flex space-x-2 items-center">
              {/* Approval Actions */}
              {issue.approvalStatus === 'pending' && (
                <>
                  <button
                    className="btn btn-xs btn-success"
                    onClick={() => onStatusChange && onStatusChange(issue._id, 'approved', 'approval')}
                  >
                    Approve
                  </button>
                  <button
                    className="btn btn-xs btn-danger"
                    onClick={() => {
                      const reason = window.prompt('Enter rejection reason:');
                      if (reason) onStatusChange && onStatusChange(issue._id, 'rejected', 'approval', reason);
                    }}
                  >
                    Reject
                  </button>
                </>
              )}
              {/* Status Actions */}
              <select
                value={issue.status}
                onChange={(e) => onStatusChange && onStatusChange(issue._id, e.target.value, 'status')}
                className="text-xs border border-gray-300 rounded px-2 py-1 bg-white"
                disabled={issue.approvalStatus !== 'approved'}
              >
                <option value="Open">Open</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
              </select>
              {/* Delete Action (resolved issues only) */}
              {issue.status === 'Resolved' && onDelete && (
                <button
                  className="btn btn-xs btn-danger flex items-center gap-1"
                  onClick={() => onDelete(issue._id)}
                  title="Delete resolved issue"
                >
                  <Trash2 size={12} />
                  Delete
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default IssueCard; 