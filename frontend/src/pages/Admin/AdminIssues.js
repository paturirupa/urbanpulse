import React, { useState, useEffect } from 'react';
import {
  Filter,
  Search,
  CheckCircle,
  Clock,
  AlertCircle,
  Download,
  RefreshCw,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import api from '../../services/api';
import toast from 'react-hot-toast';
import IssueCard from '../../components/Issues/IssueCard';

const AdminIssues = () => {
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    status: '',
    priority: '',
    category: '',
    approvalStatus: '',
    search: ''
  });
  const [searchInput, setSearchInput] = useState('');
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 50,
    total: 0,
    pages: 0
  });
  const [showFilters, setShowFilters] = useState(false);
  const [showResolved, setShowResolved] = useState(false);

  // Fetch issues
  const fetchIssues = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: pagination.page,
        limit: pagination.limit,
        ...filters
      });

      const response = await api.get(`/admin/issues?${params}`);
      if (response.data.success) {
        setIssues(response.data.data.issues);
        setPagination(response.data.data.pagination);
      }
    } catch (error) {
      console.error('Error fetching issues:', error);
      toast.error('Failed to fetch issues');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIssues();
  }, [pagination.page, filters]);

  // Handle status or approval update
  const handleStatusUpdate = async (issueId, value, type, rejectionReason) => {
    try {
      let response;
      if (type === 'approval') {
        response = await api.patch(`/admin/issues/${issueId}/approval`, {
          approvalStatus: value,
          rejectionReason: rejectionReason || ''
        });
      } else {
        response = await api.patch(`/issues/${issueId}/status`, {
          status: value,
          resolutionNotes: value === 'Resolved' ? 'Issue has been resolved by admin.' : ''
        });
      }
      if (response.data.success) {
        fetchIssues();
        toast.success(type === 'approval' ? `Issue ${value}` : `Issue status updated to ${value}`);
      }
    } catch (error) {
      console.error('Error updating issue', error);
      toast.error('Failed to update issue');
    }
  };

  // Handle soft delete
  const handleDelete = async (issueId) => {
    if (!window.confirm('Are you sure you want to delete this resolved issue? It will be hidden from the list.')) {
      return;
    }
    try {
      const response = await api.patch(`/admin/issues/${issueId}/delete`);
      if (response.data.success) {
        fetchIssues();
        toast.success('Issue deleted successfully');
      }
    } catch (error) {
      console.error('Error deleting issue', error);
      toast.error(error.response?.data?.message || 'Failed to delete issue');
    }
  };

  // Handle filter changes (dropdowns only, not search)
  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPagination(prev => ({ ...prev, page: 1 }));
  };

  // Handle search submit
  const handleSearch = (e) => {
    e.preventDefault();
    setFilters(prev => ({ ...prev, search: searchInput }));
    setPagination(prev => ({ ...prev, page: 1 }));
  };

  // Clear filters
  const clearFilters = () => {
    setFilters({
      status: '',
      priority: '',
      category: '',
      approvalStatus: '',
      search: ''
    });
    setSearchInput('');
    setPagination(prev => ({ ...prev, page: 1 }));
  };

  // Export issues
  const exportIssues = () => {
    const csvContent = [
      ['Title', 'Description', 'Status', 'Priority Band', 'ML Score', 'Category', 'Location', 'Reported By', 'Created At'],
      ...issues.map(issue => [
        issue.title,
        issue.description,
        issue.status,
        issue.priorityBand || '',
        issue.mlPriorityScore || '',
        issue.category,
        issue.location?.address || '',
        issue.reportedBy?.username || '',
        new Date(issue.createdAt).toLocaleDateString()
      ])
    ].map(row => row.join(',')).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `issues-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  // Split issues into 3 sections
  const pendingIssues  = issues.filter(i => i.approvalStatus === 'pending');
  const activeIssues   = issues.filter(i => i.approvalStatus === 'approved' && i.status !== 'Resolved');
  const resolvedIssues = issues.filter(i => i.status === 'Resolved');

  const getPriorityBandStats = () => {
    return activeIssues.reduce(
      (acc, issue) => {
        const band = issue.priorityBand || 'low';
        acc[band] = (acc[band] || 0) + 1;
        return acc;
      },
      { high: 0, medium: 0, low: 0 }
    );
  };

  const priorityBandStats = getPriorityBandStats();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Issue Management</h1>
          <p className="text-gray-600">Manage and track all civic issues</p>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={exportIssues}
            className="btn btn-secondary"
          >
            <Download size={16} />
            Export
          </button>
          <button
            onClick={fetchIssues}
            className="btn btn-primary"
            disabled={loading}
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card border-l-4 border-l-amber-400">
          <div className="flex items-center">
            <div className="p-2 bg-amber-100 rounded-lg">
              <Clock className="h-6 w-6 text-amber-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Pending Approval</p>
              <p className="text-2xl font-semibold text-amber-700">{pendingIssues.length}</p>
            </div>
          </div>
        </div>
        <div className="card border-l-4 border-l-blue-500">
          <div className="flex items-center">
            <div className="p-2 bg-blue-100 rounded-lg">
              <AlertCircle className="h-6 w-6 text-blue-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Active Issues</p>
              <p className="text-2xl font-semibold text-blue-700">{activeIssues.length}</p>
            </div>
          </div>
        </div>
        <div className="card border-l-4 border-l-green-500">
          <div className="flex items-center">
            <div className="p-2 bg-green-100 rounded-lg">
              <CheckCircle className="h-6 w-6 text-green-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Resolved</p>
              <p className="text-2xl font-semibold text-green-700">{resolvedIssues.length}</p>
            </div>
          </div>
        </div>
        <div className="card">
          <div className="flex items-center">
            <div className="p-2 bg-gray-100 rounded-lg">
              <div className="h-6 w-6 text-gray-600 flex items-center justify-center font-bold text-sm">
                {pagination.total}
              </div>
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Total</p>
              <p className="text-2xl font-semibold text-gray-900">{pagination.total}</p>
            </div>
          </div>
        </div>
      </div>

      {/* ML Priority Band Stats */}
      <div className="flex items-baseline gap-3">
        <h2 className="text-base font-semibold text-gray-700">ML Priority Breakdown</h2>
        <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">
          {activeIssues.length} active issues
        </span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card border-l-4 border-l-red-500">
          <div className="flex items-center">
            <div className="p-2 bg-red-100 rounded-lg">
              <AlertCircle className="h-6 w-6 text-red-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">High Priority</p>
              <p className="text-2xl font-semibold text-red-700">{priorityBandStats.high}</p>
              <p className="text-xs text-gray-400">Score &ge; 65</p>
            </div>
          </div>
        </div>
        <div className="card border-l-4 border-l-orange-400">
          <div className="flex items-center">
            <div className="p-2 bg-orange-100 rounded-lg">
              <Clock className="h-6 w-6 text-orange-500" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Medium Priority</p>
              <p className="text-2xl font-semibold text-orange-600">{priorityBandStats.medium}</p>
              <p className="text-xs text-gray-400">Score 35-64</p>
            </div>
          </div>
        </div>
        <div className="card border-l-4 border-l-green-500">
          <div className="flex items-center">
            <div className="p-2 bg-green-100 rounded-lg">
              <CheckCircle className="h-6 w-6 text-green-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Low Priority</p>
              <p className="text-2xl font-semibold text-green-700">{priorityBandStats.low}</p>
              <p className="text-xs text-gray-400">Score &lt; 35</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="card">
        <div className="card-body">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Filters</h3>
            <button
              onClick={() => setShowFilters(!showFilters)}
              className="btn btn-secondary"
            >
              <Filter size={16} />
              {showFilters ? 'Hide' : 'Show'} Filters
            </button>
          </div>

          {showFilters && (
            <div className="space-y-4">
              <form onSubmit={handleSearch} className="flex items-center space-x-4">
                <div className="flex-1">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={16} />
                    <input
                      type="text"
                      placeholder="Search issues... (press Enter)"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      className="input pl-10 w-full"
                    />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary">
                  Search
                </button>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                  <select
                    value={filters.status}
                    onChange={(e) => handleFilterChange('status', e.target.value)}
                    className="input w-full"
                  >
                    <option value="">All Statuses</option>
                    <option value="Open">Open</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
                  <select
                    value={filters.priority}
                    onChange={(e) => handleFilterChange('priority', e.target.value)}
                    className="input w-full"
                  >
                    <option value="">All Priorities</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                  <select
                    value={filters.category}
                    onChange={(e) => handleFilterChange('category', e.target.value)}
                    className="input w-full"
                  >
                    <option value="">All Categories</option>
                    <option value="Infrastructure">Infrastructure</option>
                    <option value="Safety">Safety</option>
                    <option value="Environment">Environment</option>
                    <option value="Transportation">Transportation</option>
                    <option value="Utilities">Utilities</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Approval</label>
                  <select
                    value={filters.approvalStatus}
                    onChange={(e) => handleFilterChange('approvalStatus', e.target.value)}
                    className="input w-full"
                  >
                    <option value="">All</option>
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  onClick={clearFilters}
                  className="btn btn-secondary"
                >
                  Clear Filters
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
        </div>
      ) : (
        <>
          {/* Section 1: Pending Approval */}
          {pendingIssues.length > 0 && (
            <div className="card">
              <div className="card-header bg-amber-50 border-b border-amber-200">
                <div className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-amber-600" />
                  <h3 className="text-lg font-semibold text-amber-800">
                    Pending Approval
                  </h3>
                  <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-200 text-amber-800">
                    {pendingIssues.length}
                  </span>
                </div>
              </div>
              <div className="card-body">
                <div className="space-y-4">
                  {pendingIssues.map((issue) => (
                    <IssueCard
                      key={issue._id}
                      issue={issue}
                      onStatusChange={handleStatusUpdate}
                      showActions={true}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Section 2: Active Issues */}
          <div className="card">
            <div className="card-header bg-blue-50 border-b border-blue-200">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-blue-600" />
                <h3 className="text-lg font-semibold text-blue-800">
                  Active Issues
                </h3>
                <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-200 text-blue-800">
                  {activeIssues.length}
                </span>
              </div>
            </div>
            <div className="card-body">
              {activeIssues.length > 0 ? (
                <div className="space-y-4">
                  {activeIssues.map((issue) => (
                    <IssueCard
                      key={issue._id}
                      issue={issue}
                      onStatusChange={handleStatusUpdate}
                      showActions={true}
                    />
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 text-gray-500">
                  <AlertCircle className="h-12 w-12 mx-auto mb-4 text-gray-300" />
                  <p>No active issues found.</p>
                  <p className="text-sm">Try adjusting your filters.</p>
                </div>
              )}
            </div>
          </div>

          {/* Section 3: Resolved Issues (collapsible) */}
          {resolvedIssues.length > 0 && (
            <div className="card">
              <div
                className="card-header bg-emerald-50 border-b border-emerald-200 cursor-pointer"
                onClick={() => setShowResolved(!showResolved)}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-5 w-5 text-emerald-600" />
                    <h3 className="text-lg font-semibold text-emerald-800">
                      Resolved Issues
                    </h3>
                    <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-200 text-emerald-800">
                      {resolvedIssues.length}
                    </span>
                  </div>
                  {showResolved ? (
                    <ChevronUp className="h-5 w-5 text-emerald-600" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-emerald-600" />
                  )}
                </div>
              </div>
              {showResolved && (
                <div className="card-body">
                  <div className="space-y-4">
                    {resolvedIssues.map((issue) => (
                      <IssueCard
                        key={issue._id}
                        issue={issue}
                        onStatusChange={handleStatusUpdate}
                        onDelete={handleDelete}
                        showActions={true}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Pagination */}
      {pagination.pages > 1 && (
        <div className="flex items-center justify-between">
          <div className="text-sm text-gray-700">
            Showing {((pagination.page - 1) * pagination.limit) + 1} to{' '}
            {Math.min(pagination.page * pagination.limit, pagination.total)} of{' '}
            {pagination.total} results
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setPagination(prev => ({ ...prev, page: prev.page - 1 }))}
              disabled={pagination.page === 1}
              className="btn btn-secondary disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-sm text-gray-700">
              Page {pagination.page} of {pagination.pages}
            </span>
            <button
              onClick={() => setPagination(prev => ({ ...prev, page: prev.page + 1 }))}
              disabled={pagination.page === pagination.pages}
              className="btn btn-secondary disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminIssues;
