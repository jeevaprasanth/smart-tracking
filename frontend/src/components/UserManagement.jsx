import React, { useState, useEffect } from 'react';
import {
  Users, UserPlus, ShieldCheck, User, Trash2,
  CheckCircle2, AlertCircle, Loader2, KeyRound,
  Lock, Power, RefreshCw, UserCheck, UserX, ChevronDown,
  Edit3, Settings, Database, HardDrive, Server, ShieldAlert
} from 'lucide-react';
import Toast from './Toast.jsx';
import ModalBackdrop from './ModalBackdrop.jsx';
import ConfirmationModal from './ConfirmationModal.jsx';
import { AnimatedNumber } from './KpiCards.jsx';
import { formatISTDateTime } from '../utils/dateTime.js';
import { getApiBase, setCentralServerUrl, testServerUrl } from '../config/api.js';

export default function UserManagement({ currentUser, token, activeTab = 'users', setActiveTab = null }) {
  const API_BASE = getApiBase();
  const [users, setUsers] = useState([]);
  const [adminsList, setAdminsList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState(null);

  // Sub-tab selection: 'users' | 'admins' | 'system-settings'
  const [subTab, setSubTab] = useState(() => {
    if (activeTab === 'admin-management') return 'admins';
    if (activeTab === 'system-settings') return 'system-settings';
    return 'users';
  });

  useEffect(() => {
    if (activeTab === 'admin-management') setSubTab('admins');
    else if (activeTab === 'system-settings') setSubTab('system-settings');
    else if (activeTab === 'users') setSubTab('users');
  }, [activeTab]);

  const handleTabChange = (newTab) => {
    setSubTab(newTab);
    if (setActiveTab) {
      if (newTab === 'admins') setActiveTab('admin-management');
      else if (newTab === 'system-settings') setActiveTab('system-settings');
      else setActiveTab('users');
    }
  };

  const showToast = (message, type = 'success') => {
    setToast({ id: Date.now(), message, type });
  };

  // Form state for creating new user
  const [newPsNo, setNewPsNo] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [newAssignedAdminId, setNewAssignedAdminId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  // Form state for creating new admin
  const [adminPsNo, setAdminPsNo] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [isSubmittingAdmin, setIsSubmittingAdmin] = useState(false);
  const [adminFormError, setAdminFormError] = useState(null);

  // Modal State for editing user / admin
  const [editModalUser, setEditModalUser] = useState(null);
  const [editPsNo, setEditPsNo] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editAssignedAdminId, setEditAssignedAdminId] = useState('');
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [editModalError, setEditModalError] = useState(null);

  // Modal State for resetting password directly
  const [resetModalUser, setResetModalUser] = useState(null);
  const [modalNewPassword, setModalNewPassword] = useState('');
  const [modalConfirmPassword, setModalConfirmPassword] = useState('');
  const [isSubmittingReset, setIsSubmittingReset] = useState(false);
  const [modalError, setModalError] = useState(null);

  // Confirmation Modal State
  const [userToDelete, setUserToDelete] = useState(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);
  const [userToToggleStatus, setUserToToggleStatus] = useState(null);
  const [isTogglingStatus, setIsTogglingStatus] = useState(false);

  // System Settings State
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState('');
  const [isTestingServer, setIsTestingServer] = useState(false);
  const [serverTestResult, setServerTestResult] = useState(null);

  // Fetch users list and admins list
  const fetchDirectory = async () => {
    setIsLoading(true);
    try {
      const [usersRes, adminsRes] = await Promise.all([
        fetch(`${API_BASE}/users`, { headers: { 'Authorization': `Bearer ${token}` } }),
        fetch(`${API_BASE}/users/admins`, { headers: { 'Authorization': `Bearer ${token}` } }).catch(() => null)
      ]);

      const usersJson = await usersRes.json();
      if (!usersRes.ok) {
        throw new Error(usersJson.detail || 'Failed to fetch users list');
      }
      setUsers(usersJson.users || []);

      if (adminsRes && adminsRes.ok) {
        const adminsJson = await adminsRes.json();
        setAdminsList(adminsJson.admins || []);
      } else {
        // Fallback filter from users list
        const fallbackAdmins = (usersJson.users || []).filter(u => (u.role || '').toUpperCase() === 'ADMIN');
        setAdminsList(fallbackAdmins);
      }
    } catch (err) {
      showToast(err.message || 'Error loading directory.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDirectory();
  }, [token]);

  // Handle Create User
  const handleCreateUser = async (e) => {
    e?.preventDefault();
    setFormError(null);

    if (!newPsNo.trim()) {
      setFormError('PS No is required.');
      return;
    }
    if (!newUsername.trim()) {
      setFormError('Username is required.');
      return;
    }
    if (newUsername.trim().length < 3) {
      setFormError('Username must be at least 3 characters.');
      return;
    }
    if (!newPassword.trim()) {
      setFormError('Password is required.');
      return;
    }
    if (newPassword.trim().length < 4) {
      setFormError('Password must be at least 4 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError('Passwords do not match. Please re-enter.');
      return;
    }
    if (!newAssignedAdminId) {
      setFormError('Please select an Assigned Admin for this user.');
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch(`${API_BASE}/users/create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          ps_no: newPsNo.trim().toUpperCase(),
          username: newUsername.trim(),
          password: newPassword.trim(),
          role: 'USER',
          assigned_admin_id: parseInt(newAssignedAdminId, 10)
        })
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.detail || 'Failed to create user account.');
      }

      showToast(`User '${json.user.username}' created successfully and assigned to Admin!`, 'success');
      setNewPsNo('');
      setNewUsername('');
      setNewPassword('');
      setConfirmPassword('');
      setNewAssignedAdminId('');
      await fetchDirectory();
    } catch (err) {
      setFormError(err.message || 'Error creating user.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Create Admin
  const handleCreateAdmin = async (e) => {
    e?.preventDefault();
    setAdminFormError(null);

    if (!adminPsNo.trim()) {
      setAdminFormError('PS No is required.');
      return;
    }
    if (!adminUsername.trim()) {
      setAdminFormError('Username is required.');
      return;
    }
    if (adminUsername.trim().length < 3) {
      setAdminFormError('Username must be at least 3 characters.');
      return;
    }
    if (!adminPassword.trim()) {
      setAdminFormError('Password is required.');
      return;
    }
    if (adminPassword.trim().length < 4) {
      setAdminFormError('Password must be at least 4 characters.');
      return;
    }
    if (adminPassword !== adminConfirmPassword) {
      setAdminFormError('Passwords do not match. Please re-enter.');
      return;
    }

    setIsSubmittingAdmin(true);

    try {
      const res = await fetch(`${API_BASE}/users/create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          ps_no: adminPsNo.trim().toUpperCase(),
          username: adminUsername.trim(),
          password: adminPassword.trim(),
          role: 'ADMIN',
          assigned_admin_id: null
        })
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.detail || 'Failed to create Admin account.');
      }

      showToast(`Admin account '${json.user.username}' created successfully!`, 'success');
      setAdminPsNo('');
      setAdminUsername('');
      setAdminPassword('');
      setAdminConfirmPassword('');
      await fetchDirectory();
    } catch (err) {
      setAdminFormError(err.message || 'Error creating admin.');
    } finally {
      setIsSubmittingAdmin(false);
    }
  };

  // Open Edit User Modal
  const handleOpenEditModal = (user) => {
    setEditModalUser(user);
    setEditPsNo(user.ps_no || '');
    setEditUsername(user.username || '');
    setEditAssignedAdminId(user.assigned_admin_id ? String(user.assigned_admin_id) : '');
    setEditModalError(null);
  };

  // Submit Edit User
  const handleConfirmEdit = async (e) => {
    e?.preventDefault();
    if (!editModalUser) return;
    setEditModalError(null);

    if (!editUsername.trim()) {
      setEditModalError('Username is required.');
      return;
    }
    if (!editPsNo.trim()) {
      setEditModalError('PS No is required.');
      return;
    }

    const isTargetUser = (editModalUser.role || '').toUpperCase() === 'USER';
    if (isTargetUser && !editAssignedAdminId) {
      setEditModalError('Please select an Assigned Admin for this user.');
      return;
    }

    setIsSubmittingEdit(true);

    try {
      const res = await fetch(`${API_BASE}/users/${editModalUser.username}/edit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          username: editUsername.trim(),
          ps_no: editPsNo.trim().toUpperCase(),
          assigned_admin_id: isTargetUser ? parseInt(editAssignedAdminId, 10) : null
        })
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.detail || 'Failed to update account details.');
      }

      showToast(`Account '${json.user.username}' updated successfully!`, 'success');
      setEditModalUser(null);
      await fetchDirectory();
    } catch (err) {
      setEditModalError(err.message || 'Error updating account.');
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  // Prompt Status Toggle (Activate / Deactivate) Confirmation Modal
  const handlePromptToggleStatus = (user) => {
    const activeManagers = users.filter(u => (u.role || '').toUpperCase() === 'MANAGEMENT' && u.status === 'active');
    if (user.role?.toUpperCase() === 'MANAGEMENT' && user.status === 'active' && activeManagers.length <= 1) {
      showToast('Cannot deactivate the last active Management Administrator account.', 'warning');
      return;
    }
    setUserToToggleStatus(user);
  };

  // Confirm and Execute Status Toggle (Activate / Deactivate)
  const handleConfirmToggleStatus = async () => {
    if (!userToToggleStatus || isTogglingStatus) return;
    const user = userToToggleStatus;
    const nextStatus = user.status === 'active' ? 'inactive' : 'active';
    const actionLabel = nextStatus === 'active' ? 'activate' : 'deactivate';

    setIsTogglingStatus(true);
    try {
      const res = await fetch(`${API_BASE}/users/${user.username}/status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ status: nextStatus })
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.detail || `Failed to ${actionLabel} user`);
      }
      showToast(`Account '${user.username}' is now ${nextStatus.toUpperCase()}.`, 'success');
      setUserToToggleStatus(null);
      await fetchDirectory();
    } catch (err) {
      showToast(err.message || `Error updating account status.`, 'error');
    } finally {
      setIsTogglingStatus(false);
    }
  };

  // Open Direct Reset Modal
  const handleOpenResetModal = (user) => {
    setResetModalUser(user);
    setModalNewPassword('');
    setModalConfirmPassword('');
    setModalError(null);
  };

  // Handle Direct Password Reset Submit
  const handleConfirmReset = async (e) => {
    e?.preventDefault();
    setModalError(null);

    if (!modalNewPassword.trim()) {
      setModalError('Please enter a new password.');
      return;
    }
    if (modalNewPassword.trim().length < 4) {
      setModalError('Password must be at least 4 characters long.');
      return;
    }
    if (modalNewPassword !== modalConfirmPassword) {
      setModalError('Passwords do not match. Please verify.');
      return;
    }

    setIsSubmittingReset(true);

    try {
      const res = await fetch(`${API_BASE}/users/${resetModalUser.username}/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ new_password: modalNewPassword.trim() })
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.detail || 'Failed to reset password');
      }

      showToast(`Password for '${resetModalUser.username}' has been updated successfully!`, 'success');
      setResetModalUser(null);
      await fetchDirectory();
    } catch (err) {
      setModalError(err.message || 'Error updating password.');
    } finally {
      setIsSubmittingReset(false);
    }
  };

  // Prompt Delete User Confirmation Modal
  const handlePromptDeleteUser = (user) => {
    const allManagers = users.filter(u => (u.role || '').toUpperCase() === 'MANAGEMENT');
    if (user.role?.toUpperCase() === 'MANAGEMENT' && allManagers.length <= 1) {
      showToast('Cannot delete the last Management Administrator account.', 'warning');
      return;
    }
    setUserToDelete(user);
  };

  // Confirm and Execute Delete User
  const handleConfirmDeleteUser = async () => {
    if (!userToDelete || isDeletingUser) return;
    const username = userToDelete.username;

    setIsDeletingUser(true);
    try {
      const res = await fetch(`${API_BASE}/users/${username}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.detail || 'Failed to delete account.');
      }
      showToast(`Account '${username}' deleted successfully.`, 'success');
      setUserToDelete(null);
      await fetchDirectory();
    } catch (err) {
      showToast(err.message || 'Error deleting account.', 'error');
    } finally {
      setIsDeletingUser(false);
    }
  };

  // Trigger manual backup
  const handleTriggerBackup = async () => {
    setIsBackingUp(true);
    try {
      const res = await fetch(`${API_BASE}/backup/trigger`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail || 'Backup failed');
      showToast(`Database backup created successfully: ${json.backup_file || 'users.db'}`, 'success');
    } catch (err) {
      showToast(err.message || 'Error creating database backup.', 'error');
    } finally {
      setIsBackingUp(false);
    }
  };

  // Separate lists
  const standardUsers = users.filter(u => {
    const r = (u.role || '').toUpperCase();
    return r === 'USER';
  });

  const admins = users.filter(u => {
    const r = (u.role || '').toUpperCase();
    return r === 'ADMIN' || r === 'PROJECT_ADMIN';
  });

  const activeAdminsCount = admins.filter(a => a.status === 'active').length;
  const activeUsersCount = standardUsers.filter(u => u.status === 'active').length;

  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px', position: 'relative' }}>
      {/* Floating Top-Right 3-Second Toast */}
      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* Top Header Bar & Navigation Pill Tabs */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '14px',
        borderBottom: '1px solid var(--border-color)',
        paddingBottom: '18px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            background: 'linear-gradient(135deg, #7C3AED 0%, #2563EB 100%)',
            color: '#FFFFFF',
            padding: '12px',
            borderRadius: '14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 14px rgba(124, 58, 237, 0.3)'
          }}>
            <ShieldCheck size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                Management Center
              </h2>
              <span style={{
                background: 'rgba(124, 58, 237, 0.12)',
                color: '#7C3AED',
                fontSize: '11px',
                fontWeight: 800,
                padding: '3px 9px',
                borderRadius: '8px',
                textTransform: 'uppercase',
                letterSpacing: '0.5px'
              }}>
                ADMINISTRATION ONLY
              </span>
            </div>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '2px 0 0' }}>
              Role-Based Access Control, Admin oversight, User account provisioning, and system settings
            </p>
          </div>
        </div>

        {/* View Switcher Pills */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          background: 'var(--bg-card)',
          padding: '4px',
          borderRadius: '12px',
          border: '1px solid var(--border-color)',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <button
            type="button"
            onClick={() => handleTabChange('users')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '9px',
              border: 'none',
              fontSize: '12.5px',
              fontWeight: subTab === 'users' ? 700 : 500,
              background: subTab === 'users' ? 'var(--gradient-primary)' : 'transparent',
              color: subTab === 'users' ? '#FFFFFF' : 'var(--text-secondary)',
              cursor: 'pointer',
              transition: 'all 0.18s ease'
            }}
          >
            <Users size={14} />
            <span>User Management ({standardUsers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('admins')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '9px',
              border: 'none',
              fontSize: '12.5px',
              fontWeight: subTab === 'admins' ? 700 : 500,
              background: subTab === 'admins' ? 'var(--gradient-primary)' : 'transparent',
              color: subTab === 'admins' ? '#FFFFFF' : 'var(--text-secondary)',
              cursor: 'pointer',
              transition: 'all 0.18s ease'
            }}
          >
            <ShieldCheck size={14} />
            <span>Admin Management ({admins.length})</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('system-settings')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '9px',
              border: 'none',
              fontSize: '12.5px',
              fontWeight: subTab === 'system-settings' ? 700 : 500,
              background: subTab === 'system-settings' ? 'var(--gradient-primary)' : 'transparent',
              color: subTab === 'system-settings' ? '#FFFFFF' : 'var(--text-secondary)',
              cursor: 'pointer',
              transition: 'all 0.18s ease'
            }}
          >
            <Settings size={14} />
            <span>System Settings</span>
          </button>

          <button
            type="button"
            onClick={fetchDirectory}
            title="Refresh directory"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              padding: '8px 10px',
              borderRadius: '8px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center'
            }}
          >
            <RefreshCw size={14} className={isLoading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {/* =========================================================================
          TAB 1: USER MANAGEMENT
          ========================================================================= */}
      {subTab === 'users' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* User Stat Cards */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '16px'
          }}>
            <div className="colorful-kpi-card kpi-gradient-cyan kpi-stagger-1 card-hover-elevate">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.9 }}>
                  Total Users
                </span>
                <div className="colorful-icon-box colorful-icon-box-white" style={{ width: '36px', height: '36px' }}>
                  <Users size={18} />
                </div>
              </div>
              <div style={{ fontSize: '28px', fontWeight: 800, lineHeight: 1.15 }}>
                <AnimatedNumber value={standardUsers.length} />
              </div>
              <span style={{ fontSize: '11px', opacity: 0.85, marginTop: '4px', display: 'block' }}>
                View-Only Personnel
              </span>
            </div>

            <div className="colorful-kpi-card kpi-gradient-green kpi-stagger-2 card-hover-elevate">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.9 }}>
                  Active Users
                </span>
                <div className="colorful-icon-box colorful-icon-box-white" style={{ width: '36px', height: '36px' }}>
                  <UserCheck size={18} />
                </div>
              </div>
              <div style={{ fontSize: '28px', fontWeight: 800, lineHeight: 1.15 }}>
                <AnimatedNumber value={activeUsersCount} />
              </div>
              <span style={{ fontSize: '11px', opacity: 0.85, marginTop: '4px', display: 'block' }}>
                Authorized Viewers
              </span>
            </div>

            <div className="colorful-kpi-card kpi-gradient-blue kpi-stagger-3 card-hover-elevate">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.9 }}>
                  Assigned Admins
                </span>
                <div className="colorful-icon-box colorful-icon-box-white" style={{ width: '36px', height: '36px' }}>
                  <ShieldCheck size={18} />
                </div>
              </div>
              <div style={{ fontSize: '28px', fontWeight: 800, lineHeight: 1.15 }}>
                <AnimatedNumber value={admins.length} />
              </div>
              <span style={{ fontSize: '11px', opacity: 0.85, marginTop: '4px', display: 'block' }}>
                Dashboard Owners Available
              </span>
            </div>
          </div>

          {/* Form & Table Grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(320px, 380px) 1fr',
            gap: '24px',
            alignItems: 'start'
          }}>
            {/* Create User Form */}
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '18px',
              padding: '24px',
              boxShadow: 'var(--shadow-card)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                <UserPlus size={18} style={{ color: 'var(--primary-blue)' }} />
                <h3 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                  Create User Account
                </h3>
              </div>
              <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', margin: '0 0 16px 0', lineHeight: 1.4 }}>
                Users have <strong>view-only</strong> access and can see dashboards created exclusively by their Assigned Admin.
              </p>

              {formError && (
                <div style={{
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  color: '#EF4444',
                  fontSize: '12px',
                  marginBottom: '16px'
                }}>
                  <AlertCircle size={15} style={{ flexShrink: 0 }} />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleCreateUser} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    PS No / Employee ID <span style={{ color: '#EF4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    value={newPsNo}
                    onChange={(e) => setNewPsNo(e.target.value)}
                    placeholder="e.g. 500123"
                    style={{
                      width: '100%',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '10px',
                      padding: '10px 12px',
                      fontSize: '13.5px',
                      color: 'var(--text-primary)',
                      textTransform: 'uppercase'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    Username <span style={{ color: '#EF4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="e.g. user1"
                    style={{
                      width: '100%',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '10px',
                      padding: '10px 12px',
                      fontSize: '13.5px',
                      color: 'var(--text-primary)'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    Password <span style={{ color: '#EF4444' }}>*</span>
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    style={{
                      width: '100%',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '10px',
                      padding: '10px 12px',
                      fontSize: '13.5px',
                      color: 'var(--text-primary)'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    Confirm Password <span style={{ color: '#EF4444' }}>*</span>
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    style={{
                      width: '100%',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '10px',
                      padding: '10px 12px',
                      fontSize: '13.5px',
                      color: 'var(--text-primary)'
                    }}
                  />
                </div>

                {/* Assigned Admin Selection */}
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    Assigned Admin <span style={{ color: '#EF4444' }}>*</span>
                  </label>
                  <div style={{ position: 'relative' }}>
                    <select
                      value={newAssignedAdminId}
                      onChange={(e) => setNewAssignedAdminId(e.target.value)}
                      style={{
                        width: '100%',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '10px',
                        padding: '10px 32px 10px 12px',
                        fontSize: '13.5px',
                        color: newAssignedAdminId ? 'var(--text-primary)' : 'var(--text-muted)',
                        appearance: 'none',
                        cursor: 'pointer',
                        fontWeight: newAssignedAdminId ? 600 : 400
                      }}
                    >
                      <option value="" disabled>
                        Select Assigned Admin
                      </option>
                      {admins.map((admin) => (
                        <option key={admin.id} value={admin.id}>
                          {admin.username} ({admin.ps_no || `Admin #${admin.id}`})
                        </option>
                      ))}
                    </select>
                    <div style={{
                      position: 'absolute',
                      right: '12px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      pointerEvents: 'none',
                      color: 'var(--text-muted)',
                      display: 'flex',
                      alignItems: 'center'
                    }}>
                      <ChevronDown size={15} />
                    </div>
                  </div>
                  {admins.length === 0 && (
                    <span style={{ fontSize: '11px', color: '#EF4444', marginTop: '4px', display: 'block' }}>
                      No Admin accounts created yet. Please create an Admin account first under Admin Management.
                    </span>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || admins.length === 0}
                  style={{
                    width: '100%',
                    background: 'var(--gradient-primary)',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '10px',
                    padding: '12px',
                    fontSize: '13.5px',
                    fontWeight: 700,
                    cursor: (isSubmitting || admins.length === 0) ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    marginTop: '4px',
                    boxShadow: '0 4px 12px rgba(59, 130, 246, 0.3)'
                  }}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={16} className="spin" />
                      <span>Creating User...</span>
                    </>
                  ) : (
                    <>
                      <UserPlus size={16} />
                      <span>CREATE USER</span>
                    </>
                  )}
                </button>
              </form>
            </div>

            {/* Users List Table */}
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '18px',
              padding: '24px',
              boxShadow: 'var(--shadow-card)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                  Standard Users Directory
                </h3>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                  {standardUsers.length} accounts
                </span>
              </div>

              {isLoading ? (
                <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <Loader2 size={24} className="spin" style={{ margin: '0 auto 8px' }} />
                  <span>Loading directory...</span>
                </div>
              ) : standardUsers.length === 0 ? (
                <div style={{ padding: '48px 24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <Users size={32} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
                  <p style={{ margin: 0, fontWeight: 600 }}>No user accounts found</p>
                  <p style={{ fontSize: '12px', margin: '4px 0 0' }}>Create your first user account using the form on the left.</p>
                </div>
              ) : (
                <div style={{ border: '1px solid var(--border-color)', borderRadius: '12px', overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', minWidth: '650px' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-input)', borderBottom: '1px solid var(--border-color)' }}>
                        <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 700, color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>PS No</th>
                        <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 700, color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>Username</th>
                        <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 700, color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>Assigned Admin</th>
                        <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 700, color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>Status</th>
                        <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 700, color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>Created</th>
                        <th style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {standardUsers.map((u) => {
                        const isActive = u.status === 'active';
                        return (
                          <tr key={u.id} style={{ borderBottom: '1px solid var(--border-color)', background: 'var(--bg-card)' }}>
                            <td style={{ padding: '12px 14px' }}>
                              <span style={{
                                fontFamily: 'var(--font-mono)',
                                fontWeight: 700,
                                fontSize: '12.5px',
                                color: 'var(--text-primary)',
                                background: 'var(--bg-input)',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                border: '1px solid var(--border-color)'
                              }}>
                                {u.ps_no || '—'}
                              </span>
                            </td>
                            <td style={{ padding: '12px 14px' }}>
                              <strong style={{ color: 'var(--text-primary)' }}>{u.username}</strong>
                            </td>
                            <td style={{ padding: '12px 14px' }}>
                              {u.assigned_admin_username ? (
                                <span style={{
                                  background: 'rgba(59, 130, 246, 0.1)',
                                  color: 'var(--primary-blue)',
                                  padding: '3px 8px',
                                  borderRadius: '6px',
                                  fontSize: '11.5px',
                                  fontWeight: 600,
                                  border: '1px solid rgba(59, 130, 246, 0.25)'
                                }}>
                                  {u.assigned_admin_username}
                                </span>
                              ) : (
                                <span style={{ color: '#EF4444', fontSize: '11px', fontWeight: 600 }}>Not Assigned</span>
                              )}
                            </td>
                            <td style={{ padding: '12px 14px' }}>
                              <span style={{
                                background: isActive ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                                color: isActive ? '#059669' : '#DC2626',
                                border: `1px solid ${isActive ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                                fontSize: '11px',
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: '6px'
                              }}>
                                {u.status || 'active'}
                              </span>
                            </td>
                            <td style={{ padding: '12px 14px', color: 'var(--text-muted)', fontSize: '11.5px', fontFamily: 'var(--font-mono)' }}>
                              {u.created_at ? formatISTDateTime(u.created_at) : '—'}
                            </td>
                            <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(u)}
                                  style={{
                                    background: 'var(--bg-input)',
                                    border: '1px solid var(--border-color)',
                                    color: 'var(--text-primary)',
                                    padding: '4px 8px',
                                    borderRadius: '6px',
                                    fontSize: '11.5px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                  }}
                                  title="Edit User"
                                >
                                  <Edit3 size={13} />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenResetModal(u)}
                                  style={{
                                    background: 'var(--bg-input)',
                                    border: '1px solid var(--border-color)',
                                    color: 'var(--text-primary)',
                                    padding: '4px 8px',
                                    borderRadius: '6px',
                                    fontSize: '11.5px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                  }}
                                  title="Reset Password"
                                >
                                  <KeyRound size={13} />
                                  <span>Reset</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlePromptToggleStatus(u)}
                                  style={{
                                    background: isActive ? 'rgba(239, 68, 68, 0.08)' : 'rgba(16, 185, 129, 0.08)',
                                    border: `1px solid ${isActive ? 'rgba(239, 68, 68, 0.3)' : 'rgba(16, 185, 129, 0.3)'}`,
                                    color: isActive ? '#DC2626' : '#059669',
                                    padding: '4px 8px',
                                    borderRadius: '6px',
                                    fontSize: '11.5px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                  }}
                                  title={isActive ? 'Deactivate' : 'Activate'}
                                >
                                  <Power size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlePromptDeleteUser(u)}
                                  style={{
                                    background: 'transparent',
                                    border: '1px solid var(--border-color)',
                                    color: '#EF4444',
                                    padding: '4px 8px',
                                    borderRadius: '6px',
                                    fontSize: '11.5px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center'
                                  }}
                                  title="Delete User"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 2: ADMIN MANAGEMENT
          ========================================================================= */}
      {subTab === 'admins' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Admin Stat Cards */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '16px'
          }}>
            <div className="colorful-kpi-card kpi-gradient-blue kpi-stagger-1 card-hover-elevate">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.9 }}>
                  Total Admins
                </span>
                <div className="colorful-icon-box colorful-icon-box-white" style={{ width: '36px', height: '36px' }}>
                  <ShieldCheck size={18} />
                </div>
              </div>
              <div style={{ fontSize: '28px', fontWeight: 800, lineHeight: 1.15 }}>
                <AnimatedNumber value={admins.length} />
              </div>
              <span style={{ fontSize: '11px', opacity: 0.85, marginTop: '4px', display: 'block' }}>
                Dashboard Managers
              </span>
            </div>

            <div className="colorful-kpi-card kpi-gradient-green kpi-stagger-2 card-hover-elevate">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.9 }}>
                  Active Admins
                </span>
                <div className="colorful-icon-box colorful-icon-box-white" style={{ width: '36px', height: '36px' }}>
                  <UserCheck size={18} />
                </div>
              </div>
              <div style={{ fontSize: '28px', fontWeight: 800, lineHeight: 1.15 }}>
                <AnimatedNumber value={activeAdminsCount} />
              </div>
              <span style={{ fontSize: '11px', opacity: 0.85, marginTop: '4px', display: 'block' }}>
                Authorized Creators
              </span>
            </div>

            <div className="colorful-kpi-card kpi-gradient-purple kpi-stagger-3 card-hover-elevate">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.9 }}>
                  Dashboard Isolation
                </span>
                <div className="colorful-icon-box colorful-icon-box-white" style={{ width: '36px', height: '36px' }}>
                  <HardDrive size={18} />
                </div>
              </div>
              <div style={{ fontSize: '24px', fontWeight: 800, lineHeight: 1.2 }}>
                Strict Isolation
              </div>
              <span style={{ fontSize: '11px', opacity: 0.85, marginTop: '4px', display: 'block' }}>
                Each Admin manages isolated projects
              </span>
            </div>
          </div>

          {/* Form & Table Grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(320px, 380px) 1fr',
            gap: '24px',
            alignItems: 'start'
          }}>
            {/* Create Admin Form */}
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '18px',
              padding: '24px',
              boxShadow: 'var(--shadow-card)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                <ShieldCheck size={18} style={{ color: 'var(--primary-blue)' }} />
                <h3 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                  Create Admin Account
                </h3>
              </div>
              <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', margin: '0 0 16px 0', lineHeight: 1.4 }}>
                Admins have full authority to <strong>create, edit, delete, and refresh</strong> project dashboards. Their dashboards remain completely isolated from other Admins.
              </p>

              {adminFormError && (
                <div style={{
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  color: '#EF4444',
                  fontSize: '12px',
                  marginBottom: '16px'
                }}>
                  <AlertCircle size={15} style={{ flexShrink: 0 }} />
                  <span>{adminFormError}</span>
                </div>
              )}

              <form onSubmit={handleCreateAdmin} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    PS No / Employee ID <span style={{ color: '#EF4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    value={adminPsNo}
                    onChange={(e) => setAdminPsNo(e.target.value)}
                    placeholder="e.g. ADM001"
                    style={{
                      width: '100%',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '10px',
                      padding: '10px 12px',
                      fontSize: '13.5px',
                      color: 'var(--text-primary)',
                      textTransform: 'uppercase'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    Username <span style={{ color: '#EF4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    value={adminUsername}
                    onChange={(e) => setAdminUsername(e.target.value)}
                    placeholder="e.g. admin_rcf"
                    style={{
                      width: '100%',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '10px',
                      padding: '10px 12px',
                      fontSize: '13.5px',
                      color: 'var(--text-primary)'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    Password <span style={{ color: '#EF4444' }}>*</span>
                  </label>
                  <input
                    type="password"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="••••••••"
                    style={{
                      width: '100%',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '10px',
                      padding: '10px 12px',
                      fontSize: '13.5px',
                      color: 'var(--text-primary)'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    Confirm Password <span style={{ color: '#EF4444' }}>*</span>
                  </label>
                  <input
                    type="password"
                    value={adminConfirmPassword}
                    onChange={(e) => setAdminConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    style={{
                      width: '100%',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '10px',
                      padding: '10px 12px',
                      fontSize: '13.5px',
                      color: 'var(--text-primary)'
                    }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingAdmin}
                  style={{
                    width: '100%',
                    background: 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '10px',
                    padding: '12px',
                    fontSize: '13.5px',
                    fontWeight: 700,
                    cursor: isSubmittingAdmin ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    marginTop: '4px',
                    boxShadow: '0 4px 12px rgba(37, 99, 235, 0.3)'
                  }}
                >
                  {isSubmittingAdmin ? (
                    <>
                      <Loader2 size={16} className="spin" />
                      <span>Creating Admin...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={16} />
                      <span>CREATE ADMIN</span>
                    </>
                  )}
                </button>
              </form>
            </div>

            {/* Admins List Table */}
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '18px',
              padding: '24px',
              boxShadow: 'var(--shadow-card)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                  Administrators Directory
                </h3>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                  {admins.length} accounts
                </span>
              </div>

              {isLoading ? (
                <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <Loader2 size={24} className="spin" style={{ margin: '0 auto 8px' }} />
                  <span>Loading directory...</span>
                </div>
              ) : admins.length === 0 ? (
                <div style={{ padding: '48px 24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <ShieldCheck size={32} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
                  <p style={{ margin: 0, fontWeight: 600 }}>No admin accounts registered yet</p>
                  <p style={{ fontSize: '12px', margin: '4px 0 0' }}>Create an Admin account using the form on the left.</p>
                </div>
              ) : (
                <div style={{ border: '1px solid var(--border-color)', borderRadius: '12px', overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', minWidth: '650px' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-input)', borderBottom: '1px solid var(--border-color)' }}>
                        <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 700, color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>PS No</th>
                        <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 700, color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>Username</th>
                        <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 700, color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>Dashboards</th>
                        <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 700, color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>Status</th>
                        <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 700, color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>Created</th>
                        <th style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {admins.map((admin) => {
                        const isActive = admin.status === 'active';
                        const adminDashCount = adminsList.find(a => a.id === admin.id)?.dashboards_count || 0;

                        return (
                          <tr key={admin.id} style={{ borderBottom: '1px solid var(--border-color)', background: 'var(--bg-card)' }}>
                            <td style={{ padding: '12px 14px' }}>
                              <span style={{
                                fontFamily: 'var(--font-mono)',
                                fontWeight: 700,
                                fontSize: '12.5px',
                                color: 'var(--text-primary)',
                                background: 'var(--bg-input)',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                border: '1px solid var(--border-color)'
                              }}>
                                {admin.ps_no || '—'}
                              </span>
                            </td>
                            <td style={{ padding: '12px 14px' }}>
                              <strong style={{ color: 'var(--text-primary)' }}>{admin.username}</strong>
                            </td>
                            <td style={{ padding: '12px 14px' }}>
                              <span style={{
                                background: 'rgba(37, 99, 235, 0.1)',
                                color: 'var(--primary-blue)',
                                padding: '3px 8px',
                                borderRadius: '6px',
                                fontSize: '11.5px',
                                fontWeight: 600
                              }}>
                                {adminDashCount} Dashboards
                              </span>
                            </td>
                            <td style={{ padding: '12px 14px' }}>
                              <span style={{
                                background: isActive ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                                color: isActive ? '#059669' : '#DC2626',
                                border: `1px solid ${isActive ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                                fontSize: '11px',
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: '6px'
                              }}>
                                {admin.status || 'active'}
                              </span>
                            </td>
                            <td style={{ padding: '12px 14px', color: 'var(--text-muted)', fontSize: '11.5px', fontFamily: 'var(--font-mono)' }}>
                              {admin.created_at ? formatISTDateTime(admin.created_at) : '—'}
                            </td>
                            <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(admin)}
                                  style={{
                                    background: 'var(--bg-input)',
                                    border: '1px solid var(--border-color)',
                                    color: 'var(--text-primary)',
                                    padding: '4px 8px',
                                    borderRadius: '6px',
                                    fontSize: '11.5px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                  }}
                                  title="Edit Admin"
                                >
                                  <Edit3 size={13} />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenResetModal(admin)}
                                  style={{
                                    background: 'var(--bg-input)',
                                    border: '1px solid var(--border-color)',
                                    color: 'var(--text-primary)',
                                    padding: '4px 8px',
                                    borderRadius: '6px',
                                    fontSize: '11.5px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                  }}
                                  title="Reset Password"
                                >
                                  <KeyRound size={13} />
                                  <span>Reset</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlePromptToggleStatus(admin)}
                                  style={{
                                    background: isActive ? 'rgba(239, 68, 68, 0.08)' : 'rgba(16, 185, 129, 0.08)',
                                    border: `1px solid ${isActive ? 'rgba(239, 68, 68, 0.3)' : 'rgba(16, 185, 129, 0.3)'}`,
                                    color: isActive ? '#DC2626' : '#059669',
                                    padding: '4px 8px',
                                    borderRadius: '6px',
                                    fontSize: '11.5px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                  }}
                                  title={isActive ? 'Deactivate' : 'Activate'}
                                >
                                  <Power size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlePromptDeleteUser(admin)}
                                  style={{
                                    background: 'transparent',
                                    border: '1px solid var(--border-color)',
                                    color: '#EF4444',
                                    padding: '4px 8px',
                                    borderRadius: '6px',
                                    fontSize: '11.5px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center'
                                  }}
                                  title="Delete Admin"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 3: SYSTEM SETTINGS
          ========================================================================= */}
      {subTab === 'system-settings' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: '20px'
          }}>
            {/* Database & Backups Panel */}
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '18px',
              padding: '24px',
              boxShadow: 'var(--shadow-card)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                <Database size={20} style={{ color: 'var(--primary-blue)' }} />
                <h3 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                  Database Storage &amp; Automated Backups
                </h3>
              </div>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 16px', lineHeight: 1.5 }}>
                Central SQLite database operates with high-performance Write-Ahead Logging (WAL) and automatic rolling 24-hour backups.
              </p>

              <div style={{
                background: 'var(--bg-input)',
                borderRadius: '12px',
                padding: '14px',
                border: '1px solid var(--border-color)',
                marginBottom: '18px',
                fontSize: '12.5px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Database Engine:</span>
                  <strong style={{ color: 'var(--text-primary)' }}>SQLite WAL Mode</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Registered Accounts:</span>
                  <strong style={{ color: 'var(--text-primary)' }}>{users.length} total</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Active Status:</span>
                  <span style={{ color: '#10B981', fontWeight: 700 }}>● Online &amp; Healthy</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleTriggerBackup}
                disabled={isBackingUp}
                style={{
                  background: 'var(--gradient-primary)',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '10px 18px',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: isBackingUp ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                {isBackingUp ? <Loader2 size={15} className="spin" /> : <HardDrive size={15} />}
                <span>Trigger Manual Backup Now</span>
              </button>
            </div>

            {/* Role Permissions Architecture Panel */}
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '18px',
              padding: '24px',
              boxShadow: 'var(--shadow-card)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                <ShieldAlert size={20} style={{ color: '#7C3AED' }} />
                <h3 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                  Role-Based Access Rules
                </h3>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '12.5px' }}>
                <div style={{ padding: '10px', borderRadius: '10px', background: 'rgba(124, 58, 237, 0.08)', border: '1px solid rgba(124, 58, 237, 0.2)' }}>
                  <strong style={{ color: '#7C3AED' }}>1. Management:</strong>
                  <div style={{ color: 'var(--text-secondary)', marginTop: '2px' }}>
                    Administration only. Manages Admin &amp; User accounts. Cannot open or save dashboards.
                  </div>
                </div>

                <div style={{ padding: '10px', borderRadius: '10px', background: 'rgba(37, 99, 235, 0.08)', border: '1px solid rgba(37, 99, 235, 0.2)' }}>
                  <strong style={{ color: '#2563EB' }}>2. Admin:</strong>
                  <div style={{ color: 'var(--text-secondary)', marginTop: '2px' }}>
                    Full dashboard management (create, upload Excel, save, edit, delete). Dashboards strictly isolated per Admin.
                  </div>
                </div>

                <div style={{ padding: '10px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                  <strong style={{ color: '#059669' }}>3. User:</strong>
                  <div style={{ color: 'var(--text-secondary)', marginTop: '2px' }}>
                    Strictly view-only. Can view only dashboards belonging to their Assigned Admin.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: EDIT USER / ADMIN
          ========================================================================= */}
      {editModalUser && (
        <ModalBackdrop isOpen={Boolean(editModalUser)} onClose={() => !isSubmittingEdit && setEditModalUser(null)}>
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '20px',
            width: '100%',
            maxWidth: '440px',
            padding: '28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            position: 'relative'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
              <div style={{
                width: '42px',
                height: '42px',
                borderRadius: '12px',
                background: 'rgba(59, 130, 246, 0.12)',
                color: 'var(--primary-blue)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <Edit3 size={20} />
              </div>
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                  Edit {((editModalUser.role || '').toUpperCase() === 'USER') ? 'User Account' : 'Admin Account'}
                </h3>
                <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', margin: 0 }}>
                  Account ID #{editModalUser.id} ({editModalUser.username})
                </p>
              </div>
            </div>

            {editModalError && (
              <div style={{
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                borderRadius: '10px',
                padding: '10px 12px',
                color: '#DC2626',
                fontSize: '12.5px',
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <AlertCircle size={16} />
                <span>{editModalError}</span>
              </div>
            )}

            <form onSubmit={handleConfirmEdit}>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  PS No
                </label>
                <input
                  type="text"
                  value={editPsNo}
                  onChange={(e) => setEditPsNo(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    fontSize: '14px',
                    outline: 'none',
                    textTransform: 'uppercase'
                  }}
                />
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Username
                </label>
                <input
                  type="text"
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    fontSize: '14px',
                    outline: 'none'
                  }}
                />
              </div>

              {/* For Users: Dropdown to reassign Admin */}
              {(editModalUser.role || '').toUpperCase() === 'USER' && (
                <div style={{ marginBottom: '20px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                    Assigned Admin
                  </label>
                  <div style={{ position: 'relative' }}>
                    <select
                      value={editAssignedAdminId}
                      onChange={(e) => setEditAssignedAdminId(e.target.value)}
                      style={{
                        width: '100%',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '10px',
                        padding: '10px 32px 10px 12px',
                        fontSize: '13.5px',
                        color: 'var(--text-primary)',
                        appearance: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      <option value="" disabled>Select Admin</option>
                      {admins.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.username} ({a.ps_no || `Admin #${a.id}`})
                        </option>
                      ))}
                    </select>
                    <div style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }}>
                      <ChevronDown size={15} />
                    </div>
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '20px' }}>
                <button
                  type="button"
                  onClick={() => setEditModalUser(null)}
                  disabled={isSubmittingEdit}
                  style={{
                    padding: '10px 16px',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-input)',
                    color: 'var(--text-secondary)',
                    fontWeight: 600,
                    fontSize: '13px',
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSubmittingEdit}
                  style={{
                    padding: '10px 20px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'var(--gradient-primary)',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: isSubmittingEdit ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}
                >
                  {isSubmittingEdit ? <Loader2 size={16} className="spin" /> : <CheckCircle2 size={16} />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </ModalBackdrop>
      )}

      {/* =========================================================================
          MODAL: DIRECT RESET PASSWORD
          ========================================================================= */}
      {resetModalUser && (
        <ModalBackdrop isOpen={Boolean(resetModalUser)} onClose={() => setResetModalUser(null)}>
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '20px',
            width: '100%',
            maxWidth: '440px',
            padding: '28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            position: 'relative'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
              <div style={{
                width: '42px',
                height: '42px',
                borderRadius: '12px',
                background: 'rgba(59, 130, 246, 0.12)',
                color: 'var(--primary-blue)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <KeyRound size={20} />
              </div>
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                  Reset Password
                </h3>
                <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', margin: 0 }}>
                  Target: <strong style={{ color: 'var(--text-primary)' }}>{resetModalUser.username}</strong>
                  {resetModalUser.ps_no && ` (PS: ${resetModalUser.ps_no})`}
                </p>
              </div>
            </div>

            {modalError && (
              <div style={{
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                borderRadius: '10px',
                padding: '10px 12px',
                color: '#DC2626',
                fontSize: '12.5px',
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <AlertCircle size={16} />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleConfirmReset}>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  New Password
                </label>
                <div style={{ position: 'relative' }}>
                  <Lock size={16} style={{ position: 'absolute', left: '12px', top: '12px', color: 'var(--text-muted)' }} />
                  <input
                    type="password"
                    value={modalNewPassword}
                    onChange={(e) => setModalNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    autoFocus
                    style={{
                      width: '100%',
                      padding: '10px 14px 10px 36px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-input)',
                      color: 'var(--text-primary)',
                      fontSize: '14px',
                      outline: 'none'
                    }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Confirm New Password
                </label>
                <div style={{ position: 'relative' }}>
                  <Lock size={16} style={{ position: 'absolute', left: '12px', top: '12px', color: 'var(--text-muted)' }} />
                  <input
                    type="password"
                    value={modalConfirmPassword}
                    onChange={(e) => setModalConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    style={{
                      width: '100%',
                      padding: '10px 14px 10px 36px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-input)',
                      color: 'var(--text-primary)',
                      fontSize: '14px',
                      outline: 'none'
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => setResetModalUser(null)}
                  disabled={isSubmittingReset}
                  style={{
                    padding: '10px 16px',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-input)',
                    color: 'var(--text-secondary)',
                    fontWeight: 600,
                    fontSize: '13px',
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSubmittingReset}
                  style={{
                    padding: '10px 20px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'var(--gradient-primary)',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: isSubmittingReset ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 12px rgba(59, 130, 246, 0.35)'
                  }}
                >
                  {isSubmittingReset ? <Loader2 size={16} className="spin" /> : <KeyRound size={16} />}
                  <span>RESET PASSWORD</span>
                </button>
              </div>
            </form>
          </div>
        </ModalBackdrop>
      )}

      {/* =========================================================================
          CONFIRMATION MODAL: DELETE USER / ADMIN
          ========================================================================= */}
      {userToDelete && (
        <ConfirmationModal
          isOpen={Boolean(userToDelete)}
          onClose={() => !isDeletingUser && setUserToDelete(null)}
          onConfirm={handleConfirmDeleteUser}
          isLoading={isDeletingUser}
          type="danger"
          title={`Delete ${userToDelete.role === 'ADMIN' ? 'Admin' : 'User'} Account`}
          description={`Are you sure you want to permanently delete account '${userToDelete.username}'? All associated access will be revoked immediately.`}
          details={[
            { label: 'Username', value: userToDelete.username },
            { label: 'PS No', value: userToDelete.ps_no },
            { label: 'Role', value: (userToDelete.role || 'USER').toUpperCase() }
          ]}
          note={userToDelete.role === 'ADMIN' ? 'Any users assigned to this Admin will become unassigned.' : ''}
          cancelLabel="Cancel"
          confirmLabel="Delete Account"
          loadingText="Deleting Account..."
        />
      )}

      {/* =========================================================================
          CONFIRMATION MODAL: ACTIVATE / DEACTIVATE
          ========================================================================= */}
      {userToToggleStatus && (
        <ConfirmationModal
          isOpen={Boolean(userToToggleStatus)}
          onClose={() => !isTogglingStatus && setUserToToggleStatus(null)}
          onConfirm={handleConfirmToggleStatus}
          isLoading={isTogglingStatus}
          type={userToToggleStatus.status === 'active' ? 'warning' : 'success'}
          title={userToToggleStatus.status === 'active' ? 'Deactivate Account' : 'Activate Account'}
          description={
            userToToggleStatus.status === 'active'
              ? `Are you sure you want to deactivate account '${userToToggleStatus.username}'?`
              : `Are you sure you want to activate account '${userToToggleStatus.username}'?`
          }
          details={[
            { label: 'Username', value: userToToggleStatus.username },
            { label: 'PS No', value: userToToggleStatus.ps_no }
          ]}
          note={
            userToToggleStatus.status === 'active'
              ? 'User will not be able to log in while deactivated.'
              : 'User will be able to log in immediately upon activation.'
          }
          cancelLabel="Cancel"
          confirmLabel={userToToggleStatus.status === 'active' ? 'Deactivate' : 'Activate'}
          loadingText={userToToggleStatus.status === 'active' ? 'Deactivating...' : 'Activating...'}
        />
      )}
    </div>
  );
}
