import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Wallet, Plus, Trash2, RefreshCw, Save, Loader2, Calendar,
  FolderKanban, Activity, Coins, CheckCircle2, X, Layers, Edit3, AlertCircle,
  ChevronDown, Check, Search, Database, FileText, ArrowLeftRight, RotateCcw,
  FileSpreadsheet
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { apiFetch } from '../config/api.js';
import { formatISTDateTime } from '../utils/dateTime.js';
import { exportDataToCsv } from '../utils/desktopExport.js';
import Toast from './Toast.jsx';

export const ALL_PROJECTS_OPTION = 'All Projects';
export const ALL_MONTHS_OPTION = 'All Months';
export const ALL_ACTIVITIES_OPTION = 'All Activities';

export const PREDEFINED_ACTIVITIES = [
  'Engg Released ISO',
  'Field Markup Received From Site',
  'Spooling ISO Completed',
  'Spoolgen Checking',
  'eALPS Uploading',
  'Spoolgen ISO Release To Site'
];

export const MONTHS_LIST = [ALL_MONTHS_OPTION];

export const CURRENCIES = [
  { code: 'INR', symbol: '₹', label: 'INR - Indian Rupee (₹)', spaced: false },
  { code: 'USD', symbol: '$', label: 'USD - US Dollar ($)', spaced: false },
  { code: 'EUR', symbol: '€', label: 'EUR - Euro (€)', spaced: false },
  { code: 'GBP', symbol: '£', label: 'GBP - British Pound (£)', spaced: false },
  { code: 'AED', symbol: 'د.إ', label: 'AED - UAE Dirham (د.إ)', spaced: true },
  { code: 'SAR', symbol: '﷼', label: 'SAR - Saudi Riyal (﷼)', spaced: true },
  { code: 'QAR', symbol: 'ر.ق', label: 'QAR - Qatar Riyal (ر.ق)', spaced: true },
  { code: 'KWD', symbol: 'د.ك', label: 'KWD - Kuwaiti Dinar (د.ك)', spaced: true },
  { code: 'OMR', symbol: '﷼', label: 'OMR - Omani Rial (﷼)', spaced: true },
  { code: 'BHD', symbol: 'د.ب', label: 'BHD - Bahraini Dinar (د.ب)', spaced: true },
  { code: 'JOD', symbol: 'د.أ', label: 'JOD - Jordanian Dinar (د.أ)', spaced: true },
  { code: 'EGP', symbol: 'E£', label: 'EGP - Egyptian Pound (E£)', spaced: false },
  { code: 'TRY', symbol: '₺', label: 'TRY - Turkish Lira (₺)', spaced: false },
  { code: 'CHF', symbol: 'CHF', label: 'CHF - Swiss Franc (CHF)', spaced: true },
  { code: 'SEK', symbol: 'kr', label: 'SEK - Swedish Krona (kr)', spaced: true },
  { code: 'NOK', symbol: 'kr', label: 'NOK - Norwegian Krone (kr)', spaced: true },
  { code: 'DKK', symbol: 'kr', label: 'DKK - Danish Krone (kr)', spaced: true },
  { code: 'RUB', symbol: '₽', label: 'RUB - Russian Ruble (₽)', spaced: false },
  { code: 'CNY', symbol: '¥', label: 'CNY - Chinese Yuan (¥)', spaced: false },
  { code: 'JPY', symbol: '¥', label: 'JPY - Japanese Yen (¥)', spaced: false },
  { code: 'KRW', symbol: '₩', label: 'KRW - South Korean Won (₩)', spaced: false },
  { code: 'SGD', symbol: '$', label: 'SGD - Singapore Dollar ($)', spaced: false },
  { code: 'MYR', symbol: 'RM', label: 'MYR - Malaysian Ringgit (RM)', spaced: true },
  { code: 'THB', symbol: '฿', label: 'THB - Thai Baht (฿)', spaced: false },
  { code: 'IDR', symbol: 'Rp', label: 'IDR - Indonesian Rupiah (Rp)', spaced: true },
  { code: 'PHP', symbol: '₱', label: 'PHP - Philippine Peso (₱)', spaced: false },
  { code: 'VND', symbol: '₫', label: 'VND - Vietnamese Dong (₫)', spaced: false },
  { code: 'AUD', symbol: '$', label: 'AUD - Australian Dollar ($)', spaced: false },
  { code: 'NZD', symbol: '$', label: 'NZD - New Zealand Dollar ($)', spaced: false },
  { code: 'CAD', symbol: '$', label: 'CAD - Canadian Dollar ($)', spaced: false },
  { code: 'MXN', symbol: '$', label: 'MXN - Mexican Peso ($)', spaced: false },
  { code: 'BRL', symbol: 'R$', label: 'BRL - Brazilian Real (R$)', spaced: false },
  { code: 'ZAR', symbol: 'R', label: 'ZAR - South African Rand (R)', spaced: true },
  { code: 'NGN', symbol: '₦', label: 'NGN - Nigerian Naira (₦)', spaced: false },
  { code: 'PKR', symbol: '₨', label: 'PKR - Pakistani Rupee (₨)', spaced: true },
  { code: 'BDT', symbol: '৳', label: 'BDT - Bangladeshi Taka (৳)', spaced: false },
  { code: 'LKR', symbol: 'Rs', label: 'LKR - Sri Lankan Rupee (Rs)', spaced: true },
  { code: 'NPR', symbol: 'रू', label: 'NPR - Nepalese Rupee (रू)', spaced: true },
  { code: 'HKD', symbol: 'HK$', label: 'HKD - Hong Kong Dollar (HK$)', spaced: false },
  { code: 'TWD', symbol: 'NT$', label: 'TWD - Taiwan Dollar (NT$)', spaced: false },
  { code: 'PLN', symbol: 'zł', label: 'PLN - Polish Zloty (zł)', spaced: true },
  { code: 'ILS', symbol: '₪', label: 'ILS - Israeli Shekel (₪)', spaced: false },
  { code: 'CZK', symbol: 'Kč', label: 'CZK - Czech Koruna (Kč)', spaced: true },
  { code: 'HUF', symbol: 'Ft', label: 'HUF - Hungarian Forint (Ft)', spaced: true },
  { code: 'CLP', symbol: '$', label: 'CLP - Chilean Peso ($)', spaced: false },
  { code: 'COP', symbol: '$', label: 'COP - Colombian Peso ($)', spaced: false },
  { code: 'PEN', symbol: 'S/', label: 'PEN - Peruvian Sol (S/)', spaced: true }
];

const ADD_ACTIVITY_SENTINEL = '__ADD_CUSTOM_ACTIVITY__';

function normalizeCurrencyCode(code) {
  const clean = String(code || '').trim().toUpperCase();
  return clean || 'INR';
}

const DEFAULT_INR_PER_CURRENCY_UNIT = {
  INR: 1,
  USD: 83.5,
  EUR: 90.5,
  GBP: 106,
  AED: 22.75,
  SAR: 24.71,
  QAR: 22.94,
  KWD: 272,
  OMR: 216.9,
  BHD: 221.5,
  JOD: 117.8,
  EGP: 1.7,
  TRY: 2.45,
  CHF: 95,
  SEK: 7.85,
  NOK: 7.75,
  DKK: 12.15,
  RUB: 0.85,
  CNY: 11.55,
  JPY: 0.55,
  KRW: 0.06,
  SGD: 62.2,
  MYR: 18.8,
  THB: 2.42,
  IDR: 0.0053,
  PHP: 1.44,
  VND: 0.0033,
  AUD: 54.5,
  NZD: 49.8,
  CAD: 60.5,
  MXN: 4.15,
  BRL: 14.5,
  ZAR: 4.6,
  NGN: 0.052,
  PKR: 0.3,
  BDT: 0.7,
  LKR: 0.28,
  NPR: 0.625,
  HKD: 10.75,
  TWD: 2.6,
  PLN: 21,
  ILS: 22.8,
  CZK: 3.6,
  HUF: 0.22,
  CLP: 0.088,
  COP: 0.02,
  PEN: 22.4
};

function getExchangeRateForCurrency(targetCurrency, ratesMap = DEFAULT_INR_PER_CURRENCY_UNIT) {
  const code = normalizeCurrencyCode(targetCurrency);
  if (code === 'INR') return 1;
  const fromMap = ratesMap && Number(ratesMap[code]);
  if (Number.isFinite(fromMap) && fromMap > 0) return fromMap;
  const fallback = Number(DEFAULT_INR_PER_CURRENCY_UNIT[code]);
  return Number.isFinite(fallback) && fallback > 0 ? fallback : 1;
}

function formatExchangeRate(rate) {
  const num = Number(rate);
  if (!Number.isFinite(num) || num <= 0) return '1.00';
  return num >= 1 ? num.toFixed(2) : num.toFixed(4);
}

function getEffectiveExchangeRate(targetCurrency, ratesMap = DEFAULT_INR_PER_CURRENCY_UNIT) {
  const raw = getExchangeRateForCurrency(targetCurrency, ratesMap);
  if (normalizeCurrencyCode(targetCurrency) === 'INR') return 1;
  const rounded = raw >= 1 ? Math.round(raw * 100) / 100 : Math.round(raw * 10000) / 10000;
  return rounded > 0 ? rounded : 1;
}

function convertInrToCurrency(inrAmount, targetCurrency, ratesMap = DEFAULT_INR_PER_CURRENCY_UNIT) {
  const num = Number(inrAmount);
  const safeInr = Number.isFinite(num) && num >= 0 ? num : 0;
  const divisor = getEffectiveExchangeRate(targetCurrency, ratesMap);
  return Math.round((safeInr / divisor) * 100) / 100;
}

function getCurrencyMeta(code) {
  const normalized = normalizeCurrencyCode(code);
  return (
    CURRENCIES.find((c) => c.code === normalized) || {
      code: normalized,
      symbol: normalized,
      label: normalized,
      spaced: true
    }
  );
}

function formatMoney(amount, currencyCode) {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  const normalized = normalizeCurrencyCode(currencyCode);
  const meta = getCurrencyMeta(normalized);
  const formattedNumber = safe.toLocaleString(normalized === 'INR' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  });
  return meta.spaced ? `${meta.symbol} ${formattedNumber}` : `${meta.symbol}${formattedNumber}`;
}

function formatConvertedFieldDisplay(amount, currencyCode) {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  const normalized = normalizeCurrencyCode(currencyCode);
  const meta = getCurrencyMeta(normalized);
  if (safe === 0) {
    return meta.spaced ? `${meta.symbol} 0` : `${meta.symbol}0`;
  }
  const formattedNumber = safe.toLocaleString(normalized === 'INR' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const baseText = meta.spaced ? `${meta.symbol} ${formattedNumber}` : `${meta.symbol}${formattedNumber}`;
  return normalized !== 'INR' ? `${baseText} ${normalized}` : baseText;
}

function formatConvertedRateDisplay(rateValue, currencyCode) {
  const num = Number(rateValue);
  const safe = Number.isFinite(num) && num >= 0 ? num : 0;
  const normalized = normalizeCurrencyCode(currencyCode);
  const meta = getCurrencyMeta(normalized);
  if (safe === 0) {
    return meta.spaced ? `${meta.symbol} 0` : `${meta.symbol}0`;
  }
  const rounded4 = Math.round(safe * 10000) / 10000;
  const formattedNumber = rounded4.toLocaleString(normalized === 'INR' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4
  });
  const baseText = meta.spaced ? `${meta.symbol} ${formattedNumber}` : `${meta.symbol}${formattedNumber}`;
  return normalized !== 'INR' ? `${baseText} ${normalized}` : baseText;
}

function formatNumber(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('en-US', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  });
}

function formatCurrencyValueOnly(amount, currencyCode) {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  const normalized = normalizeCurrencyCode(currencyCode);
  return safe.toLocaleString(normalized === 'INR' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  });
}

function dedupeActivities(list) {
  const seen = new Set();
  const out = [];
  (list || []).forEach((item) => {
    const clean = String(item || '').trim();
    const low = clean.toLowerCase();
    if (
      !clean ||
      low === ALL_ACTIVITIES_OPTION.toLowerCase() ||
      seen.has(low)
    ) {
      return;
    }
    seen.add(low);
    out.push(clean);
  });
  return out;
}

function getActivitySetKey(activities) {
  return dedupeActivities(activities)
    .map((a) => a.toLowerCase())
    .sort()
    .join('||');
}

export default function ActivityCostTracking({
  dashboards = [],
  authToken,
  theme = 'light'
}) {
  const isDark = theme === 'dark';
  const entryFormRef = useRef(null);
  const activityDropdownRef = useRef(null);
  const skipNextAutoQtyRef = useRef(false);
  const editRestoreFiltersRef = useRef(null);

  const [projects, setProjects] = useState([]);
  const [availableMonths, setAvailableMonths] = useState([]);
  // Default filters: All Projects, All Months, All Activities (empty multi-select array)
  const [selectedProject, setSelectedProject] = useState(ALL_PROJECTS_OPTION);
  const [selectedMonth, setSelectedMonth] = useState(ALL_MONTHS_OPTION);
  const selectedMonthRef = useRef(selectedMonth);
  selectedMonthRef.current = selectedMonth;
  const [selectedActivities, setSelectedActivities] = useState([]);
  const [activityCountsMap, setActivityCountsMap] = useState({});
  const [isActivityDropdownOpen, setIsActivityDropdownOpen] = useState(false);
  const [activitySearchQuery, setActivitySearchQuery] = useState('');
  const [selectedCurrency, setSelectedCurrency] = useState('INR');
  const [exchangeRatesMap, setExchangeRatesMap] = useState(DEFAULT_INR_PER_CURRENCY_UNIT);
  const [exchangeRateSource, setExchangeRateSource] = useState('fallback');
  const [isRefreshingRates, setIsRefreshingRates] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const [customActivities, setCustomActivities] = useState([]);
  const [records, setRecords] = useState([]);
  const [isLoadingRecords, setIsLoadingRecords] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [recordPendingDelete, setRecordPendingDelete] = useState(null);

  // Entry / Edit form state
  const [editingRecordId, setEditingRecordId] = useState(null);
  const [description, setDescription] = useState('Sheets');
  const [qty, setQty] = useState('0');
  const [rate, setRate] = useState('');
  const [isFetchingQty, setIsFetchingQty] = useState(false);
  const [sheetAvailabilityNote, setSheetAvailabilityNote] = useState('');
  const [isSavingRecord, setIsSavingRecord] = useState(false);
  const [deletingRowId, setDeletingRowId] = useState(null);

  // Add Custom Activity Modal state
  const [showAddActivityModal, setShowAddActivityModal] = useState(false);
  const [newActivityName, setNewActivityName] = useState('');
  const [newActivityDefaultDesc, setNewActivityDefaultDesc] = useState('');
  const [addActivityError, setAddActivityError] = useState('');
  const [isCreatingActivity, setIsCreatingActivity] = useState(false);

  const [toast, setToast] = useState(null);
  const showToast = useCallback((message, type = 'success') => {
    setToast({ id: Date.now(), message, type });
  }, []);

  const authHeaders = useMemo(() => ({
    'Content-Type': 'application/json',
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
  }), [authToken]);

  const isPredefinedOrAllActivity = useCallback((actName) => {
    const clean = String(actName || '').trim().toLowerCase();
    if (!clean || clean === ALL_ACTIVITIES_OPTION.toLowerCase()) return true;
    return PREDEFINED_ACTIVITIES.some((p) => p.toLowerCase() === clean);
  }, []);

  const allSelectableActivities = useMemo(() => {
    const list = [...PREDEFINED_ACTIVITIES];
    customActivities.forEach((c) => {
      const clean = String(c?.name || '').trim();
      if (clean && !list.some((x) => x.toLowerCase() === clean.toLowerCase())) {
        list.push(clean);
      }
    });
    return list;
  }, [customActivities]);

  const isAllActivitiesSelected = useMemo(() => {
    if (allSelectableActivities.length === 0) return false;
    const selSet = new Set(selectedActivities.map((a) => a.toLowerCase()));
    return allSelectableActivities.every((a) => selSet.has(a.toLowerCase()));
  }, [allSelectableActivities, selectedActivities]);

  // Close multi-select dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (activityDropdownRef.current && !activityDropdownRef.current.contains(e.target)) {
        setIsActivityDropdownOpen(false);
        setActivitySearchQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 1. Load ONLY projects that have an active saved Project Dashboard
  const fetchProjects = useCallback(async () => {
    const fallbackMap = new Map();
    (dashboards || []).forEach((d) => {
      const pName = (d.project_name || d.name || '').trim();
      if (pName && !fallbackMap.has(pName.toLowerCase())) {
        fallbackMap.set(pName.toLowerCase(), {
          project_name: pName,
          dashboard_id: d.id || null,
          dashboard_name: d.name || pName
        });
      }
    });

    try {
      const res = await apiFetch('/activity-cost/projects', {
        headers: authHeaders
      });
      if (res.ok) {
        const json = await res.json();
        const serverMap = new Map();
        (json.projects || []).forEach((p) => {
          const pName = (p.project_name || '').trim();
          if (pName && !serverMap.has(pName.toLowerCase())) {
            serverMap.set(pName.toLowerCase(), p);
          }
        });
        const sorted = Array.from(serverMap.values()).sort((a, b) =>
          a.project_name.localeCompare(b.project_name)
        );
        setProjects(sorted);
        return;
      }
    } catch (err) {
      console.warn('[ActivityCost] Could not fetch dashboard projects from backend:', err?.message);
    }

    const sortedFallback = Array.from(fallbackMap.values()).sort((a, b) =>
      a.project_name.localeCompare(b.project_name)
    );
    setProjects(sortedFallback);
  }, [dashboards, authHeaders]);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const fetchExchangeRates = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) setIsRefreshingRates(true);
      try {
        const res = await apiFetch(
          `/activity-cost/exchange-rates${forceRefresh ? '?refresh=true' : ''}`,
          { headers: authHeaders }
        );
        if (res.ok) {
          const json = await res.json();
          if (json?.rates && typeof json.rates === 'object') {
            setExchangeRatesMap((prev) => ({ ...DEFAULT_INR_PER_CURRENCY_UNIT, ...prev, ...json.rates }));
            setExchangeRateSource(json.source || 'fallback');
          }
        }
      } catch (err) {
        console.warn('[ActivityCost] Could not fetch exchange rates:', err?.message);
      } finally {
        if (forceRefresh) setIsRefreshingRates(false);
      }
    },
    [authHeaders]
  );

  useEffect(() => {
    fetchExchangeRates(false);
  }, [fetchExchangeRates]);

  const activeProjectMeta = useMemo(() => {
    if (!selectedProject || selectedProject === ALL_PROJECTS_OPTION) return null;
    return projects.find((p) => p.project_name === selectedProject) || null;
  }, [projects, selectedProject]);

  const predefinedActivitiesKey = useMemo(() => {
    return dedupeActivities(selectedActivities)
      .filter((a) => isPredefinedOrAllActivity(a))
      .map((a) => a.toLowerCase())
      .sort()
      .join('||');
  }, [selectedActivities, isPredefinedOrAllActivity]);

  // 1b. Dynamically load Month dropdown options from dashboard dataset for Project + Activity
  const fetchAvailableMonths = useCallback(
    async (projName, actNames, dashId = null) => {
      try {
        const res = await apiFetch('/activity-cost/months', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            project_name: projName || ALL_PROJECTS_OPTION,
            dashboard_id: dashId || null,
            activity_names: (actNames || []).filter((a) => isPredefinedOrAllActivity(a))
          })
        });
        if (res.ok) {
          const json = await res.json();
          const list = Array.isArray(json.months) ? json.months : [];
          setAvailableMonths(list);
          return list;
        }
      } catch (err) {
        console.warn('[ActivityCost] Could not fetch dynamic dashboard months:', err?.message);
      }
      return [];
    },
    [authHeaders, isPredefinedOrAllActivity]
  );

  useEffect(() => {
    let active = true;
    const predefActs = predefinedActivitiesKey ? predefinedActivitiesKey.split('||') : [];
    fetchAvailableMonths(
      selectedProject,
      predefActs,
      activeProjectMeta?.dashboard_id || null
    ).then((list) => {
      if (!active || editingRecordId) return;
      const curMonth = selectedMonthRef.current;
      if (
        list.length > 0 &&
        curMonth &&
        curMonth !== ALL_MONTHS_OPTION &&
        !list.some((m) => m.toLowerCase() === curMonth.toLowerCase())
      ) {
        setSelectedMonth(ALL_MONTHS_OPTION);
      }
    });
    return () => {
      active = false;
    };
  }, [
    selectedProject,
    activeProjectMeta?.dashboard_id,
    predefinedActivitiesKey,
    dashboards,
    editingRecordId,
    fetchAvailableMonths
  ]);

  const monthDropdownOptions = useMemo(() => {
    const out = [ALL_MONTHS_OPTION];
    const seen = new Set([ALL_MONTHS_OPTION.toLowerCase()]);
    (availableMonths || []).forEach((m) => {
      const clean = String(m || '').trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        out.push(clean);
      }
    });
    if (
      selectedMonth &&
      selectedMonth !== ALL_MONTHS_OPTION &&
      !seen.has(selectedMonth.toLowerCase())
    ) {
      out.push(selectedMonth);
    }
    return out;
  }, [availableMonths, selectedMonth]);

  const activeGridFilters = useMemo(() => {
    if (editingRecordId && editRestoreFiltersRef.current) {
      return editRestoreFiltersRef.current;
    }
    return {
      project: selectedProject,
      month: selectedMonth,
      activities: selectedActivities,
      activity:
        selectedActivities.length === 0
          ? ALL_ACTIVITIES_OPTION
          : selectedActivities.join(', ')
    };
  }, [editingRecordId, selectedProject, selectedMonth, selectedActivities]);

  // 2. Fetch persisted cost records (filtered by Project, Month, Activity) and custom activities
  const fetchCostData = useCallback(async (overrideFilters = null) => {
    setIsLoadingRecords(true);
    try {
      const fProj = overrideFilters ? overrideFilters.project : activeGridFilters.project;
      const fMonth = overrideFilters ? overrideFilters.month : activeGridFilters.month;
      const fAct = overrideFilters ? overrideFilters.activity : activeGridFilters.activity;

      const params = new URLSearchParams();
      if (fProj) params.set('project_name', fProj);
      if (fMonth) params.set('month_name', fMonth);
      if (fAct) params.set('activity_name', fAct);

      const res = await apiFetch(`/activity-cost/records?${params.toString()}`, {
        headers: authHeaders
      });
      if (res.ok) {
        const json = await res.json();
        setRecords(Array.isArray(json.records) ? json.records : []);
        setCustomActivities(Array.isArray(json.custom_activities) ? json.custom_activities : []);
      }
    } catch (err) {
      console.error('[ActivityCost] Failed to load persisted records:', err);
    } finally {
      setIsLoadingRecords(false);
    }
  }, [activeGridFilters.project, activeGridFilters.month, activeGridFilters.activity, authHeaders]);

  useEffect(() => {
    fetchCostData();
  }, [fetchCostData]);

  // Refresh button: reset filters to All Projects / All Months / All Activities and reload latest data
  const handleRefreshAll = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setIsActivityDropdownOpen(false);
    try {
      const resetProj = ALL_PROJECTS_OPTION;
      const resetMonth = ALL_MONTHS_OPTION;
      const resetAct = ALL_ACTIVITIES_OPTION;

      const params = new URLSearchParams();
      params.set('project_name', resetProj);
      params.set('month_name', resetMonth);
      params.set('activity_name', resetAct);

      const [projRes, recRes, monthsRes, fxRes] = await Promise.all([
        apiFetch('/activity-cost/projects', { headers: authHeaders }),
        apiFetch(`/activity-cost/records?${params.toString()}`, { headers: authHeaders }),
        apiFetch('/activity-cost/months', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            project_name: resetProj,
            dashboard_id: null,
            activity_names: []
          })
        }).catch(() => null),
        apiFetch('/activity-cost/exchange-rates?refresh=true', { headers: authHeaders }).catch(() => null)
      ]);
      if (fxRes && fxRes.ok) {
        const fxJson = await fxRes.json().catch(() => null);
        if (fxJson?.rates && typeof fxJson.rates === 'object') {
          setExchangeRatesMap((prev) => ({ ...DEFAULT_INR_PER_CURRENCY_UNIT, ...prev, ...fxJson.rates }));
          setExchangeRateSource(fxJson.source || 'fallback');
        }
      }
      if (!projRes.ok) {
        throw new Error('Failed to refresh project list.');
      }
      const projJson = await projRes.json();
      const serverMap = new Map();
      (projJson.projects || []).forEach((p) => {
        const pName = (p.project_name || '').trim();
        if (pName && !serverMap.has(pName.toLowerCase())) {
          serverMap.set(pName.toLowerCase(), p);
        }
      });
      const latestProjects = Array.from(serverMap.values()).sort((a, b) =>
        a.project_name.localeCompare(b.project_name)
      );

      if (!recRes.ok) {
        throw new Error('Failed to refresh cost tracking records.');
      }
      const recJson = await recRes.json();
      const latestRecords = Array.isArray(recJson.records) ? recJson.records : [];
      const latestCustomActs = Array.isArray(recJson.custom_activities)
        ? recJson.custom_activities
        : [];
      const latestMonths =
        monthsRes && monthsRes.ok
          ? (await monthsRes.json().catch(() => ({}))).months || []
          : availableMonths;

      // Clear active filters cleanly and display all records without auto-overwriting with stale state
      skipNextAutoQtyRef.current = true;
      editRestoreFiltersRef.current = null;
      setEditingRecordId(null);

      setProjects(latestProjects);
      if (Array.isArray(latestMonths)) {
        setAvailableMonths(latestMonths);
      }
      setCustomActivities(latestCustomActs);
      setSelectedProject(resetProj);
      setSelectedMonth(resetMonth);
      setSelectedActivities([]);
      setActivityCountsMap({});
      setDescription('Sheets');
      setQty('0');
      setSheetAvailabilityNote('');
      setRecords(latestRecords);

      showToast('Data refreshed successfully.', 'success');
    } catch (err) {
      showToast(err?.message || 'Failed to refresh Activity Cost Tracking data.', 'error');
    } finally {
      setIsRefreshing(false);
    }
  };

  // 3. Auto-calculate individual and combined sheet counts for all selected activities
  const fetchAutoSheetCountsBatch = useCallback(
    async (projName, monthName, actNames, dashId = null, preserveExisting = false) => {
      const cleanList = dedupeActivities(actNames);
      if (cleanList.length === 0) {
        setActivityCountsMap({});
        setQty('0');
        setSheetAvailabilityNote('');
        return;
      }

      const predefinedActs = cleanList.filter((a) => isPredefinedOrAllActivity(a));
      const customActs = cleanList.filter((a) => !isPredefinedOrAllActivity(a));

      if (predefinedActs.length === 0) {
        setActivityCountsMap((prev) => {
          const next = {};
          customActs.forEach((a) => {
            const low = a.toLowerCase();
            const existing = prev[low];
            next[low] = existing || {
              activity_name: a,
              count: 0,
              rawCount: '0',
              is_custom: true
            };
          });
          return next;
        });
        setSheetAvailabilityNote('Manual entry mode (custom activity)');
        return;
      }

      setIsFetchingQty(true);
      try {
        const res = await apiFetch('/activity-cost/sheet-counts', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            project_name: projName || ALL_PROJECTS_OPTION,
            dashboard_id: dashId,
            month_name: monthName || ALL_MONTHS_OPTION,
            activity_names: predefinedActs
          })
        });
        if (res.ok) {
          const json = await res.json();
          const fetchedByLow = {};
          (json.counts || []).forEach((item) => {
            const name = String(item.activity_name || '').trim();
            if (name) {
              fetchedByLow[name.toLowerCase()] = {
                activity_name: name,
                count: Number(item.qty || 0),
                rawCount: String(Number(item.qty || 0)),
                is_custom: false,
                is_available: Boolean(item.is_available)
              };
            }
          });

          setActivityCountsMap((prev) => {
            const next = {};
            cleanList.forEach((act) => {
              const low = act.toLowerCase();
              const isCust = !isPredefinedOrAllActivity(act);
              if (preserveExisting && prev[low]) {
                next[low] = prev[low];
              } else if (!isCust && fetchedByLow[low]) {
                next[low] = fetchedByLow[low];
              } else if (prev[low]) {
                next[low] = prev[low];
              } else {
                next[low] = {
                  activity_name: act,
                  count: 0,
                  rawCount: '0',
                  is_custom: isCust
                };
              }
            });
            return next;
          });

          const anyAvail = (json.counts || []).some((c) => c.is_available);
          if (!anyAvail) {
            setSheetAvailabilityNote('No project sheet data found for selection');
          } else {
            const scopeLabel =
              projName && projName !== ALL_PROJECTS_OPTION ? projName : 'All Projects';
            const monthLabel =
              monthName && monthName !== ALL_MONTHS_OPTION ? monthName : 'All Months';
            setSheetAvailabilityNote(
              `Auto-loaded Actual Sheet Counts (${scopeLabel} • ${monthLabel})`
            );
          }
        }
      } catch (err) {
        console.warn('[ActivityCost] Batch sheet count fetch failed:', err?.message);
      } finally {
        setIsFetchingQty(false);
      }
    },
    [authHeaders, isPredefinedOrAllActivity]
  );

  useEffect(() => {
    if (skipNextAutoQtyRef.current) {
      skipNextAutoQtyRef.current = false;
      return;
    }
    fetchAutoSheetCountsBatch(
      selectedProject,
      selectedMonth,
      selectedActivities,
      activeProjectMeta?.dashboard_id || null,
      Boolean(editingRecordId)
    );
  }, [
    selectedProject,
    selectedMonth,
    selectedActivities,
    activeProjectMeta?.dashboard_id,
    editingRecordId,
    fetchAutoSheetCountsBatch
  ]);

  // Toggle single activity inside multi-select dropdown
  const handleToggleActivity = (actName) => {
    const clean = String(actName || '').trim();
    if (!clean) return;
    setSelectedActivities((prev) => {
      const exists = prev.some((a) => a.toLowerCase() === clean.toLowerCase());
      let nextList;
      if (exists) {
        nextList = prev.filter((a) => a.toLowerCase() !== clean.toLowerCase());
      } else {
        nextList = dedupeActivities([...prev, clean]);
      }
      if (!editingRecordId) {
        if (nextList.length === 0) {
          setDescription('Sheets');
        } else if (nextList.length === 1 && !isPredefinedOrAllActivity(nextList[0])) {
          const customObj = customActivities.find(
            (c) => c.name.toLowerCase() === nextList[0].toLowerCase()
          );
          setDescription(customObj?.default_description || '');
        } else {
          setDescription('Sheets');
        }
      }
      return nextList;
    });
  };

  // Toggle Select All Activities
  const handleToggleSelectAllActivities = () => {
    if (isAllActivitiesSelected) {
      setSelectedActivities([]);
      if (!editingRecordId) {
        setDescription('Sheets');
      }
    } else {
      const allClean = dedupeActivities(allSelectableActivities);
      setSelectedActivities(allClean);
      if (!editingRecordId) {
        setDescription('Sheets');
      }
    }
  };

  // Edit custom activity count directly inside Activity dropdown
  const handleCustomActivityCountChange = (actName, raw) => {
    const low = String(actName || '').trim().toLowerCase();
    if (!low) return;
    if (raw === '') {
      setActivityCountsMap((prev) => ({
        ...prev,
        [low]: {
          activity_name: actName,
          count: 0,
          rawCount: '',
          is_custom: true
        }
      }));
      return;
    }
    const parsed = parseFloat(raw);
    if (Number.isNaN(parsed)) return;
    const safeVal = parsed < 0 ? 0 : parsed;
    setActivityCountsMap((prev) => ({
      ...prev,
      [low]: {
        activity_name: actName,
        count: safeVal,
        rawCount: parsed < 0 ? '0' : raw,
        is_custom: true
      }
    }));
  };

  const selectedActivityItems = useMemo(() => {
    return selectedActivities.map((actName) => {
      const low = actName.toLowerCase();
      const entry = activityCountsMap[low];
      const isCustom = !isPredefinedOrAllActivity(actName);
      const num = Number(entry?.count ?? 0);
      const safeCount = Number.isFinite(num) && num >= 0 ? num : 0;
      return {
        activity_name: actName,
        count: safeCount,
        rawCount: entry?.rawCount !== undefined ? entry.rawCount : String(safeCount),
        is_custom: isCustom
      };
    });
  }, [selectedActivities, activityCountsMap, isPredefinedOrAllActivity]);

  const totalSelectedCount = useMemo(() => {
    const sum = selectedActivityItems.reduce((acc, item) => acc + (Number(item.count) || 0), 0);
    return Math.round(sum * 100) / 100;
  }, [selectedActivityItems]);

  // Keep qty string in sync cleanly with combined selected count
  useEffect(() => {
    setQty(String(totalSelectedCount));
  }, [totalSelectedCount]);

  // Prevent negative numeric inputs
  const handleRateChange = (raw) => {
    if (raw === '') {
      setRate('');
      return;
    }
    const parsed = parseFloat(raw);
    if (Number.isNaN(parsed)) return;
    setRate(parsed < 0 ? '0' : raw);
  };

  const handleQtyChange = (raw) => {
    if (raw === '') {
      setQty('');
      return;
    }
    const parsed = parseFloat(raw);
    if (Number.isNaN(parsed)) return;
    setQty(parsed < 0 ? '0' : raw);
  };

  // 4. Currency selection (applies ONLY to the current form/record being entered or edited — never overwrites saved rows)
  const handleCurrencyChange = (newCurrency) => {
    setSelectedCurrency(newCurrency);
  };

  // 5. Add Custom Activity permanently with strict duplicate validation
  const handleCreateCustomActivity = async (e) => {
    e?.preventDefault();
    const cleanName = newActivityName.trim();
    if (!cleanName) {
      const msg = 'Please enter an activity name.';
      setAddActivityError(msg);
      showToast(msg, 'error');
      return;
    }

    const norm = cleanName.toLowerCase();
    if (
      norm === ALL_ACTIVITIES_OPTION.toLowerCase() ||
      PREDEFINED_ACTIVITIES.some((p) => p.toLowerCase() === norm) ||
      customActivities.some((c) => c.name.toLowerCase() === norm)
    ) {
      const msg = `Activity "${cleanName}" already exists.`;
      setAddActivityError(msg);
      showToast(msg, 'error');
      return;
    }

    setAddActivityError('');
    setIsCreatingActivity(true);
    try {
      const res = await apiFetch('/activity-cost/activities', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          name: cleanName,
          default_description: newActivityDefaultDesc.trim()
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.detail || 'Failed to add custom activity.');
      }
      const added = json.activity;
      setCustomActivities((prev) => {
        const exists = prev.some((c) => c.name.toLowerCase() === added.name.toLowerCase());
        return exists ? prev : [...prev, added].sort((a, b) => a.name.localeCompare(b.name));
      });
      setSelectedActivities((prev) => dedupeActivities([...prev, added.name]));
      if (added.default_description && selectedActivities.length === 0) {
        setDescription(added.default_description);
      }
      setNewActivityName('');
      setNewActivityDefaultDesc('');
      setAddActivityError('');
      setShowAddActivityModal(false);
      showToast(`Custom activity "${added.name}" added successfully.`, 'success');
    } catch (err) {
      const msg = err.message || 'Could not add custom activity.';
      setAddActivityError(msg);
      showToast(msg, 'error');
    } finally {
      setIsCreatingActivity(false);
    }
  };

  // 6. Real-time Total Calculation: Total Amount (INR) = Total Count * Rate (INR) + Converted Amount
  const liveTotal = useMemo(() => {
    const q = selectedActivities.length > 0 ? totalSelectedCount : parseFloat(qty);
    const r = parseFloat(rate);
    const safeQ = Number.isFinite(q) && q >= 0 ? q : 0;
    const safeR = Number.isFinite(r) && r >= 0 ? r : 0;
    return Math.round(safeQ * safeR * 100) / 100;
  }, [selectedActivities.length, totalSelectedCount, qty, rate]);

  const normalizedSelectedCurrency = useMemo(
    () => normalizeCurrencyCode(selectedCurrency),
    [selectedCurrency]
  );

  const currentExchangeRate = useMemo(
    () => getEffectiveExchangeRate(normalizedSelectedCurrency, exchangeRatesMap),
    [normalizedSelectedCurrency, exchangeRatesMap]
  );

  // Display-only Converted Rate: Rate (INR) / Exchange Rate (INR if base currency selected)
  const liveConvertedRate = useMemo(() => {
    const r = parseFloat(rate);
    const safeR = Number.isFinite(r) && r > 0 ? r : 0;
    if (safeR === 0) return 0;
    if (normalizedSelectedCurrency === 'INR') return safeR;
    const divisor = currentExchangeRate > 0 ? currentExchangeRate : 1;
    return Math.round((safeR / divisor) * 10000) / 10000;
  }, [rate, normalizedSelectedCurrency, currentExchangeRate]);

  // Automatically convert Total Amount (INR) into selected currency using active exchange rate
  const liveConvertedTotal = useMemo(
    () => convertInrToCurrency(liveTotal, normalizedSelectedCurrency, exchangeRatesMap),
    [liveTotal, normalizedSelectedCurrency, exchangeRatesMap]
  );

  const handleCancelEdit = () => {
    const restore = editRestoreFiltersRef.current;
    editRestoreFiltersRef.current = null;
    setEditingRecordId(null);
    setRate('');
    if (restore) {
      setSelectedProject(restore.project);
      setSelectedMonth(restore.month);
      setSelectedActivities(restore.activities || []);
      setDescription(
        restore.activities?.length === 1 && !isPredefinedOrAllActivity(restore.activities[0])
          ? ''
          : 'Sheets'
      );
    } else {
      setSelectedActivities([]);
      setActivityCountsMap({});
      setDescription('Sheets');
    }
  };

  // 7. Save or Update Entry permanently (multi-activity aware + unique Project + Month + Activity Set key)
  const handleSaveEntry = async (e) => {
    e?.preventDefault();
    if (isSavingRecord) return;

    const cleanActs = dedupeActivities(selectedActivities);
    if (cleanActs.length === 0) {
      showToast('Please select at least one activity before saving.', 'error');
      return;
    }

    const projToSave = selectedProject || ALL_PROJECTS_OPTION;
    const monthToSave = selectedMonth || ALL_MONTHS_OPTION;
    const dispActivityName = cleanActs.join(', ');
    const payloadActivityCounts = selectedActivityItems.map((item) => ({
      activity_name: item.activity_name,
      count: item.count,
      is_custom: item.is_custom
    }));
    const qVal = totalSelectedCount;
    const rVal = parseFloat(rate === '' ? '0' : rate);

    if (!Number.isFinite(qVal) || qVal < 0) {
      showToast('Please enter a valid non-negative Quantity.', 'error');
      return;
    }
    if (!Number.isFinite(rVal) || rVal < 0) {
      showToast('Please enter a valid non-negative Rate.', 'error');
      return;
    }

    const isCustom = payloadActivityCounts.some((c) => c.is_custom);
    const descToSave = description.trim() || (isCustom && cleanActs.length === 1 ? '-' : 'Sheets');
    const newSetKey = getActivitySetKey(cleanActs);

    // Enforce unique key (Project + Month + Activity Set) when saving a new entry
    if (!editingRecordId) {
      const duplicateExists = records.some((rec) => {
        const recActs =
          Array.isArray(rec.activities) && rec.activities.length > 0
            ? rec.activities
            : [rec.activity_name];
        return (
          rec.project_name.trim().toLowerCase() === projToSave.trim().toLowerCase() &&
          rec.month_name.trim().toLowerCase() === monthToSave.trim().toLowerCase() &&
          getActivitySetKey(recActs) === newSetKey
        );
      });
      if (duplicateExists) {
        showToast(
          `An entry already exists for ${projToSave} • ${monthToSave} • ${dispActivityName}. Use Edit to modify it.`,
          'error'
        );
        return;
      }
    }

    setIsSavingRecord(true);
    try {
      const totalInrVal = Math.round(qVal * rVal * 100) / 100;
      const convertedVal = convertInrToCurrency(totalInrVal, normalizedSelectedCurrency, exchangeRatesMap);

      if (editingRecordId) {
        const res = await apiFetch(`/activity-cost/records/${editingRecordId}`, {
          method: 'PUT',
          headers: authHeaders,
          body: JSON.stringify({
            project_name: projToSave,
            dashboard_id: activeProjectMeta?.dashboard_id || null,
            month_name: monthToSave,
            activity_name: dispActivityName,
            activity_names: cleanActs,
            activity_counts: payloadActivityCounts,
            is_custom: isCustom,
            description: descToSave,
            qty: qVal,
            rate: rVal,
            currency: normalizedSelectedCurrency,
            converted_amount: convertedVal
          })
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json.detail || 'Failed to update activity cost record.');
        }

        const updatedRecord = json.record;
        if (updatedRecord) {
          setRecords((prev) => prev.map((r) => (r.id === editingRecordId ? updatedRecord : r)));
        }

        const restore = editRestoreFiltersRef.current;
        editRestoreFiltersRef.current = null;
        setEditingRecordId(null);
        setRate('');

        let nextFilters = {
          project: projToSave,
          month: monthToSave,
          activity: dispActivityName
        };
        let nextActsState = cleanActs;
        if (restore) {
          const restoreActs = restore.activities || [];
          const matchesProj =
            restore.project === ALL_PROJECTS_OPTION ||
            restore.project.trim().toLowerCase() === projToSave.trim().toLowerCase();
          const matchesMonth =
            restore.month === ALL_MONTHS_OPTION ||
            restore.month.trim().toLowerCase() === monthToSave.trim().toLowerCase();
          const cleanLowSet = new Set(cleanActs.map((a) => a.toLowerCase()));
          const matchesAct =
            restoreActs.length === 0 ||
            restoreActs.some((ra) => cleanLowSet.has(ra.toLowerCase()));
          if (matchesProj && matchesMonth && matchesAct) {
            nextFilters = restore;
            nextActsState = restoreActs;
          }
        }

        setSelectedProject(nextFilters.project);
        setSelectedMonth(nextFilters.month);
        setSelectedActivities(nextActsState);
        setDescription(
          nextActsState.length === 1 && !isPredefinedOrAllActivity(nextActsState[0])
            ? ''
            : 'Sheets'
        );

        showToast('Activity cost record updated successfully.', 'success');
        await fetchCostData(nextFilters);
      } else {
        const res = await apiFetch('/activity-cost/records', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            dashboard_id: activeProjectMeta?.dashboard_id || null,
            project_name: projToSave,
            month_name: monthToSave,
            activity_name: dispActivityName,
            activity_names: cleanActs,
            activity_counts: payloadActivityCounts,
            is_custom: isCustom,
            description: descToSave,
            qty: qVal,
            rate: rVal,
            currency: normalizedSelectedCurrency,
            converted_amount: convertedVal
          })
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json.detail || 'Failed to save cost record.');
        }
        setRate('');
        showToast('Activity cost entry saved successfully.', 'success');
        await fetchCostData();
      }
    } catch (err) {
      showToast(err.message || 'Failed to save cost entry.', 'error');
    } finally {
      setIsSavingRecord(false);
    }
  };

  // 8. Edit Button Handler: Load saved activities + individual counts without overwriting them
  const handleEditRecord = (rec) => {
    const recActs = dedupeActivities(
      Array.isArray(rec.activities) && rec.activities.length > 0
        ? rec.activities
        : [rec.activity_name]
    );
    const countsObj = {};
    if (Array.isArray(rec.activity_counts) && rec.activity_counts.length > 0) {
      rec.activity_counts.forEach((c) => {
        const cName = String(c.activity_name || '').trim();
        if (cName) {
          const num = Number(c.count ?? 0);
          countsObj[cName.toLowerCase()] = {
            activity_name: cName,
            count: Number.isFinite(num) ? num : 0,
            rawCount: String(Number.isFinite(num) ? num : 0),
            is_custom: Boolean(c.is_custom || !isPredefinedOrAllActivity(cName))
          };
        }
      });
    } else if (recActs.length === 1) {
      const cName = recActs[0];
      const num = Number(rec.qty ?? 0);
      countsObj[cName.toLowerCase()] = {
        activity_name: cName,
        count: Number.isFinite(num) ? num : 0,
        rawCount: String(Number.isFinite(num) ? num : 0),
        is_custom: Boolean(rec.is_custom || !isPredefinedOrAllActivity(cName))
      };
    }

    if (!editingRecordId) {
      editRestoreFiltersRef.current = {
        project: selectedProject,
        month: selectedMonth,
        activities: selectedActivities,
        activity:
          selectedActivities.length === 0
            ? ALL_ACTIVITIES_OPTION
            : selectedActivities.join(', ')
      };
    }
    skipNextAutoQtyRef.current = true;
    setIsActivityDropdownOpen(false);
    setEditingRecordId(rec.id);
    setSelectedProject(rec.project_name || ALL_PROJECTS_OPTION);
    setSelectedMonth(rec.month_name || ALL_MONTHS_OPTION);
    setSelectedActivities(recActs);
    setActivityCountsMap(countsObj);
    const anyCust = rec.is_custom || recActs.some((a) => !isPredefinedOrAllActivity(a));
    setDescription(rec.description ?? (anyCust && recActs.length === 1 ? '' : 'Sheets'));
    setQty(String(rec.qty ?? 0));
    setRate(String(rec.rate ?? 0));
    setSelectedCurrency((rec.currency || 'INR').toUpperCase());
    setSheetAvailabilityNote(
      `Editing saved entry (#${rec.id}) — ${recActs.length} activity(ies) & individual counts preserved`
    );
    entryFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleDeleteRow = async (recordId) => {
    setDeletingRowId(recordId);
    try {
      const res = await apiFetch(`/activity-cost/records/${recordId}`, {
        method: 'DELETE',
        headers: authHeaders
      });
      if (!res.ok) {
        throw new Error('Failed to delete record.');
      }
      if (editingRecordId === recordId) {
        handleCancelEdit();
      }
      setRecordPendingDelete(null);
      setRecords((prev) => prev.filter((r) => r.id !== recordId));
      await fetchCostData();
      showToast('Record deleted successfully.', 'success');
    } catch (err) {
      showToast(err.message || 'Could not delete record.', 'error');
    } finally {
      setDeletingRowId(null);
    }
  };

  const handleResetEntry = () => {
    editRestoreFiltersRef.current = null;
    setEditingRecordId(null);
    setSelectedActivities([]);
    setActivityCountsMap({});
    setDescription('Sheets');
    setQty('0');
    setRate('');
    setSheetAvailabilityNote('');
  };

  // Client-side search across Cost Tracking Records without altering saved state
  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return records;
    return records.filter((rec) => {
      const recActs = Array.isArray(rec.activities) && rec.activities.length > 0
        ? rec.activities.join(', ')
        : String(rec.activity_name || '');
      const haystack = [
        rec.month_name,
        rec.project_name,
        recActs,
        rec.currency,
        rec.description,
        formatISTDateTime(rec.created_at)
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [records, searchQuery]);

  // Summary Cards & Table Footer: Entries, Total Qty, Grand Total (INR), and Converted Totals grouped per currency
  const summaryStats = useMemo(() => {
    let totalQty = 0;
    let grandTotalInr = 0;
    const convertedMap = {};
    filteredRecords.forEach((rec) => {
      const q = Number(rec.qty);
      const r = Number(rec.rate);
      const safeQ = Number.isFinite(q) ? q : 0;
      const safeR = Number.isFinite(r) ? r : 0;
      const rowCurr = normalizeCurrencyCode(rec.currency);
      const parsedTotalInr = Number(rec.total);
      const rowTotalInr = Number.isFinite(parsedTotalInr)
        ? Math.round(parsedTotalInr * 100) / 100
        : Math.round(safeQ * safeR * 100) / 100;
      const parsedConv = Number(rec.converted_amount);
      const rowConverted =
        rec.converted_amount != null && Number.isFinite(parsedConv) && (parsedConv > 0 || rowTotalInr === 0)
          ? Math.round(parsedConv * 100) / 100
          : convertInrToCurrency(rowTotalInr, rowCurr, exchangeRatesMap);
      totalQty += safeQ;
      grandTotalInr += rowTotalInr;
      convertedMap[rowCurr] = Math.round(((convertedMap[rowCurr] || 0) + rowConverted) * 100) / 100;
    });
    const convertedTotals = Object.entries(convertedMap).map(([currency, amount]) => ({
      currency,
      amount
    }));
    return {
      entriesCount: filteredRecords.length,
      totalQty: Math.round(totalQty * 100) / 100,
      grandTotalInr: Math.round(grandTotalInr * 100) / 100,
      convertedTotals
    };
  }, [filteredRecords, exchangeRatesMap]);

  const handleExportExcel = async () => {
    if (isExportingExcel || filteredRecords.length === 0) return;
    setIsExportingExcel(true);
    try {
      const headers = [
        { key: 'month', label: 'Month' },
        { key: 'project', label: 'Project' },
        { key: 'activities', label: 'Activities' },
        { key: 'individual_counts', label: 'Individual Counts' },
        { key: 'total_count', label: 'Total Count' },
        { key: 'currency', label: 'Currency' },
        { key: 'description', label: 'Description' },
        { key: 'rate_inr', label: 'Rate (INR)' },
        { key: 'amount_inr', label: 'Amount (INR)' },
        { key: 'converted_amount', label: 'Converted Amount' },
        { key: 'created_date', label: 'Created Date' }
      ];
      const rows = filteredRecords.map((rec) => {
        const recActs = dedupeActivities(
          Array.isArray(rec.activities) && rec.activities.length > 0 ? rec.activities : [rec.activity_name]
        );
        const recCountsList =
          Array.isArray(rec.activity_counts) && rec.activity_counts.length > 0
            ? rec.activity_counts
            : [{ activity_name: rec.activity_name, count: rec.qty }];
        const qVal = Number(rec.qty || 0);
        const rVal = Number(rec.rate || 0);
        const rowCurr = normalizeCurrencyCode(rec.currency);
        const rowTotalInr = Number.isFinite(Number(rec.total))
          ? Math.round(Number(rec.total) * 100) / 100
          : Math.round(qVal * rVal * 100) / 100;
        const parsedConv = Number(rec.converted_amount);
        const rowConverted =
          rec.converted_amount != null && Number.isFinite(parsedConv) && (parsedConv > 0 || rowTotalInr === 0)
            ? Math.round(parsedConv * 100) / 100
            : convertInrToCurrency(rowTotalInr, rowCurr, exchangeRatesMap);
        return {
          month: rec.month_name,
          project: rec.project_name,
          activities: recActs.join(', '),
          individual_counts: recCountsList.map((c) => formatNumber(Number(c.count || 0))).join(' + '),
          total_count: qVal,
          currency: rowCurr,
          description: rec.description || '-',
          rate_inr: rVal,
          amount_inr: rowTotalInr,
          converted_amount: `${rowCurr} ${formatCurrencyValueOnly(rowConverted, rowCurr)}`,
          created_date: formatISTDateTime(rec.created_at)
        };
      });
      rows.push({
        month: `Total (${summaryStats.entriesCount} ${summaryStats.entriesCount === 1 ? 'Entry' : 'Entries'})`,
        project: '',
        activities: '',
        individual_counts: '',
        total_count: summaryStats.totalQty,
        currency: '',
        description: '',
        rate_inr: '',
        amount_inr: summaryStats.grandTotalInr,
        converted_amount: summaryStats.convertedTotals
          .map((t) => `${t.currency} ${formatCurrencyValueOnly(t.amount, t.currency)}`)
          .join(' | '),
        created_date: ''
      });
      const res = await exportDataToCsv(headers, rows, 'Activity_Cost_Tracking_Records.csv');
      if (!res?.canceled) {
        showToast('Cost tracking records exported for Excel.', 'success');
      }
    } catch (err) {
      showToast(err?.message || 'Failed to export Excel data.', 'error');
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleExportPdf = async () => {
    if (isExportingPdf || filteredRecords.length === 0) return;
    setIsExportingPdf(true);
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(15, 23, 42);
      doc.text('Activity Cost Tracking - Cost Tracking Records', 14, 15);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Filter: ${activeGridFilters.project} | ${activeGridFilters.month} | ${activeGridFilters.activity}`,
        14,
        21
      );

      const body = filteredRecords.map((rec) => {
        const recActs = dedupeActivities(
          Array.isArray(rec.activities) && rec.activities.length > 0 ? rec.activities : [rec.activity_name]
        );
        const recCountsList =
          Array.isArray(rec.activity_counts) && rec.activity_counts.length > 0
            ? rec.activity_counts
            : [{ activity_name: rec.activity_name, count: rec.qty }];
        const qVal = Number(rec.qty || 0);
        const rVal = Number(rec.rate || 0);
        const rowCurr = normalizeCurrencyCode(rec.currency);
        const rowTotalInr = Number.isFinite(Number(rec.total))
          ? Math.round(Number(rec.total) * 100) / 100
          : Math.round(qVal * rVal * 100) / 100;
        const parsedConv = Number(rec.converted_amount);
        const rowConverted =
          rec.converted_amount != null && Number.isFinite(parsedConv) && (parsedConv > 0 || rowTotalInr === 0)
            ? Math.round(parsedConv * 100) / 100
            : convertInrToCurrency(rowTotalInr, rowCurr, exchangeRatesMap);
        return [
          rec.month_name,
          rec.project_name,
          recActs.join(', '),
          recCountsList.map((c) => formatNumber(Number(c.count || 0))).join(' + '),
          formatNumber(qVal),
          rowCurr,
          rec.description || '-',
          `INR ${formatCurrencyValueOnly(rVal, 'INR')}`,
          `INR ${formatCurrencyValueOnly(rowTotalInr, 'INR')}`,
          `${rowCurr} ${formatCurrencyValueOnly(rowConverted, rowCurr)}`,
          formatISTDateTime(rec.created_at)
        ];
      });

      const foot = [[
        `Total (${summaryStats.entriesCount} ${summaryStats.entriesCount === 1 ? 'Entry' : 'Entries'})`,
        '', '', '',
        formatNumber(summaryStats.totalQty),
        '', '', '-',
        `INR ${formatCurrencyValueOnly(summaryStats.grandTotalInr, 'INR')}`,
        summaryStats.convertedTotals
          .map((t) => `${t.currency} ${formatCurrencyValueOnly(t.amount, t.currency)}`)
          .join('\n'),
        ''
      ]];

      autoTable(doc, {
        startY: 26,
        head: [[
          'Month', 'Project', 'Activities', 'Individual Counts', 'Total Count',
          'Currency', 'Description', 'Rate (INR)', 'Amount (INR)', 'Converted Amount', 'Created Date'
        ]],
        body,
        foot,
        styles: { fontSize: 8, cellPadding: 2.5 },
        headStyles: { fillColor: [248, 250, 252], textColor: [71, 85, 105], fontStyle: 'bold' },
        footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' }
      });

      const filename = 'Activity_Cost_Tracking_Records.pdf';
      if (typeof window !== 'undefined' && window.electronAPI?.saveExportFile) {
        const dataUri = doc.output('datauristring');
        const base64Data = dataUri.split(',')[1] || '';
        const saveRes = await window.electronAPI.saveExportFile({
          defaultName: filename,
          extension: 'pdf',
          base64Data
        });
        if (!saveRes?.canceled) {
          showToast('PDF exported successfully.', 'success');
        }
      } else {
        doc.save(filename);
        showToast('PDF exported successfully.', 'success');
      }
    } catch (err) {
      showToast(err?.message || 'Failed to export PDF.', 'error');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const currencyMeta = useMemo(
    () => getCurrencyMeta(normalizedSelectedCurrency),
    [normalizedSelectedCurrency]
  );
  const isCustomSelected = selectedActivities.some((a) => !isPredefinedOrAllActivity(a));

  const modalBackdropStyle = {
    position: 'fixed',
    inset: 0,
    width: '100vw',
    height: '100vh',
    zIndex: 9999,
    background: 'rgba(2, 6, 23, 0.65)',
    backdropFilter: 'blur(4px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '16px',
    boxSizing: 'border-box',
    overflowY: 'auto',
    overflowX: 'hidden'
  };

  const getModalCardStyle = (maxWidthPx) => ({
    width: '100%',
    maxWidth: `min(${maxWidthPx}px, calc(100vw - 32px))`,
    maxHeight: 'calc(100vh - 32px)',
    overflowY: 'auto',
    overflowX: 'hidden',
    boxSizing: 'border-box',
    margin: 'auto',
    background: 'var(--bg-card)',
    borderRadius: '18px',
    border: '1px solid var(--border-color)',
    boxShadow: '0 24px 48px rgba(0, 0, 0, 0.35)',
    padding: '24px',
    animation: 'popupScaleIn 0.18s cubic-bezier(0.16, 1, 0.3, 1) forwards'
  });

  const inputStyle = {
    width: '100%',
    padding: '9px 12px',
    borderRadius: '10px',
    border: '1px solid var(--border-color)',
    background: 'var(--bg-input)',
    color: 'var(--text-primary)',
    fontSize: '13px',
    fontWeight: 600,
    outline: 'none',
    boxSizing: 'border-box'
  };

  const labelStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    fontSize: '11px',
    fontWeight: 800,
    textTransform: 'uppercase',
    letterSpacing: '0.6px',
    color: 'var(--text-muted)',
    marginBottom: '6px'
  };

  return (
    <div className="fade-in act-cost-page" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {toast && (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      {/* ==================== PAGE TITLE ROW (Matches Reference Image) ==================== */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '0 2px' }}>
        <div
          style={{
            width: '38px',
            height: '38px',
            borderRadius: '10px',
            background: isDark ? 'rgba(14, 165, 233, 0.16)' : '#E0F2FE',
            color: isDark ? '#38BDF8' : '#0284C7',
            border: isDark ? '1px solid rgba(56, 189, 248, 0.3)' : '1px solid #BAE6FD',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}
        >
          <Wallet size={19} />
        </div>
        <h2
          style={{
            margin: 0,
            fontSize: '21px',
            fontWeight: 800,
            color: 'var(--text-primary)',
            letterSpacing: '-0.3px'
          }}
        >
          Activity Cost Tracking
        </h2>
      </div>

      {/* ==================== 4 KPI CARDS IN ONE ROW ==================== */}
      <div
        className="act-cost-kpi-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: '14px'
        }}
      >
        {/* Card 1: Total Entries */}
        <div
          style={{
            background: 'var(--bg-card)',
            borderRadius: '14px',
            border: '1px solid var(--border-color)',
            boxShadow: 'var(--shadow-card)',
            padding: '15px 18px',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            minWidth: 0
          }}
        >
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '11px',
              background: isDark ? 'rgba(37, 99, 235, 0.16)' : '#EFF6FF',
              border: isDark ? '1px solid rgba(59, 130, 246, 0.3)' : '1px solid #DBEAFE',
              color: isDark ? '#60A5FA' : '#2563EB',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <Database size={20} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '2px' }}>
              Total Entries
            </div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.15 }}>
              {summaryStats.entriesCount}
            </div>
          </div>
        </div>

        {/* Card 2: Total Sheets */}
        <div
          style={{
            background: 'var(--bg-card)',
            borderRadius: '14px',
            border: '1px solid var(--border-color)',
            boxShadow: 'var(--shadow-card)',
            padding: '15px 18px',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            minWidth: 0
          }}
        >
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '11px',
              background: isDark ? 'rgba(37, 99, 235, 0.16)' : '#EFF6FF',
              border: isDark ? '1px solid rgba(59, 130, 246, 0.3)' : '1px solid #DBEAFE',
              color: isDark ? '#60A5FA' : '#2563EB',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <FileText size={20} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '2px' }}>
              Total Sheets
            </div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.15 }}>
              {formatNumber(summaryStats.totalQty)}
            </div>
          </div>
        </div>

        {/* Card 3: Grand Total (INR) */}
        <div
          style={{
            background: isDark
              ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(5, 150, 105, 0.08) 100%)'
              : 'linear-gradient(135deg, #F2FBF6 0%, #ECFDF5 100%)',
            borderRadius: '14px',
            border: isDark ? '1px solid rgba(16, 185, 129, 0.28)' : '1px solid #D1FAE5',
            boxShadow: 'var(--shadow-card)',
            padding: '15px 18px',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            minWidth: 0
          }}
        >
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '11px',
              background: isDark ? 'rgba(16, 185, 129, 0.2)' : '#DCFCE7',
              border: isDark ? '1px solid rgba(52, 211, 153, 0.3)' : '1px solid #BBF7D0',
              color: isDark ? '#34D399' : '#16A34A',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <Coins size={20} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '2px' }}>
              Grand Total (INR)
            </div>
            <div style={{ fontSize: '21px', fontWeight: 800, color: isDark ? '#6EE7B7' : '#15803D', lineHeight: 1.15 }}>
              {formatMoney(summaryStats.grandTotalInr, 'INR')}
            </div>
          </div>
        </div>

        {/* Card 4: Converted Totals */}
        <div
          style={{
            background: isDark
              ? 'linear-gradient(135deg, rgba(217, 119, 6, 0.14) 0%, rgba(180, 83, 9, 0.08) 100%)'
              : 'linear-gradient(135deg, #FFFDF5 0%, #FEF7E8 100%)',
            borderRadius: '14px',
            border: isDark ? '1px solid rgba(245, 158, 11, 0.3)' : '1px solid #FDE68A',
            boxShadow: 'var(--shadow-card)',
            padding: '13px 18px',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            minWidth: 0
          }}
        >
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '11px',
              background: isDark ? 'rgba(245, 158, 11, 0.2)' : '#FEF3C7',
              border: isDark ? '1px solid rgba(251, 191, 36, 0.3)' : '1px solid #FDE68A',
              color: isDark ? '#FBBF24' : '#D97706',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <ArrowLeftRight size={20} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '2px' }}>
              Converted Totals
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
              {summaryStats.convertedTotals.length === 0 ? (
                <div style={{ fontSize: '15px', fontWeight: 800, color: isDark ? '#FCD34D' : '#9A3412', lineHeight: 1.25 }}>
                  {normalizedSelectedCurrency} 0
                </div>
              ) : (
                summaryStats.convertedTotals.map((t) => (
                  <div
                    key={t.currency}
                    style={{ fontSize: '15px', fontWeight: 800, color: isDark ? '#FCD34D' : '#9A3412', lineHeight: 1.28, whiteSpace: 'nowrap' }}
                  >
                    {t.currency} {formatCurrencyValueOnly(t.amount, t.currency)}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ==================== TOP FILTERS: PROJECT, MONTH, ACTIVITY, CURRENCY ==================== */}
      <div
        className="act-cost-filter-card"
        style={{
          background: 'var(--bg-card)',
          borderRadius: '14px',
          border: '1px solid var(--border-color)',
          boxShadow: 'var(--shadow-card)',
          padding: '14px 18px'
        }}
      >
        <div
          className="act-cost-filter-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(145px, 1fr) minmax(135px, 0.95fr) minmax(165px, 1.1fr) minmax(195px, 1.35fr) auto auto',
            gap: '12px',
            alignItems: 'end'
          }}
        >
          {/* 1. Project Filter (Default: All Projects) */}
          <div>
            <label style={labelStyle} htmlFor="cost-project-select">
              <FolderKanban size={13} style={{ color: '#0284C7' }} />
              <span>Project</span>
            </label>
            <select
              id="cost-project-select"
              value={selectedProject}
              onChange={(e) => setSelectedProject(e.target.value)}
              style={{
                ...inputStyle,
                cursor: 'pointer',
                background: 'var(--bg-dropdown, var(--bg-input))'
              }}
            >
              <option value={ALL_PROJECTS_OPTION}>{ALL_PROJECTS_OPTION}</option>
              {projects.map((p) => (
                <option key={p.project_name} value={p.project_name}>
                  {p.project_name}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Month Filter (Default: All Months) */}
          <div>
            <label style={labelStyle} htmlFor="cost-month-select">
              <Calendar size={13} style={{ color: '#8B5CF6' }} />
              <span>Month</span>
            </label>
            <select
              id="cost-month-select"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              style={{
                ...inputStyle,
                cursor: 'pointer',
                background: 'var(--bg-dropdown, var(--bg-input))'
              }}
            >
              {monthDropdownOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {/* 3. Compact Multi-Select Activity Dropdown (single-line 39px height matching other filters) */}
          <div ref={activityDropdownRef} style={{ position: 'relative' }}>
            <label style={labelStyle} htmlFor="cost-activity-multiselect-trigger">
              <Activity size={13} style={{ color: '#06B6D4' }} />
              <span>Activity</span>
            </label>
            <button
              id="cost-activity-multiselect-trigger"
              type="button"
              aria-expanded={isActivityDropdownOpen}
              title={
                selectedActivities.length > 0
                  ? selectedActivities.join(', ')
                  : ALL_ACTIVITIES_OPTION
              }
              onClick={() => {
                setIsActivityDropdownOpen((o) => {
                  const next = !o;
                  if (!next) setActivitySearchQuery('');
                  return next;
                });
              }}
              style={{
                ...inputStyle,
                height: '39px',
                padding: '0 30px 0 12px',
                cursor: 'pointer',
                background: 'var(--bg-dropdown, var(--bg-input))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-start',
                textAlign: 'left',
                position: 'relative',
                overflow: 'hidden',
                whiteSpace: 'nowrap'
              }}
            >
              <span
                style={{
                  display: 'block',
                  width: '100%',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  color:
                    selectedActivities.length === 0
                      ? 'var(--text-primary)'
                      : isDark
                        ? '#38BDF8'
                        : '#0284C7',
                  fontWeight: selectedActivities.length === 0 ? 600 : 700,
                  fontSize: '13px'
                }}
              >
                {selectedActivities.length === 0
                  ? ALL_ACTIVITIES_OPTION
                  : selectedActivities.length === 1
                    ? '1 Activity Selected'
                    : `${selectedActivities.length} Activities Selected`}
              </span>
              <ChevronDown
                size={15}
                style={{
                  position: 'absolute',
                  right: '10px',
                  top: '50%',
                  transform: `translateY(-50%) ${isActivityDropdownOpen ? 'rotate(180deg)' : ''}`,
                  transition: 'transform 0.15s ease',
                  color: 'var(--text-muted)',
                  pointerEvents: 'none'
                }}
              />
            </button>

            {isActivityDropdownOpen && (
              <div
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  left: 0,
                  width: '310px',
                  maxWidth: 'calc(100vw - 36px)',
                  zIndex: 1200,
                  background: isDark ? '#0F172A' : '#FFFFFF',
                  border: '1px solid var(--border-color)',
                  borderRadius: '12px',
                  boxShadow: '0 14px 32px rgba(2, 6, 23, 0.28)',
                  padding: '8px',
                  boxSizing: 'border-box'
                }}
              >
                {/* Search Input */}
                <div style={{ position: 'relative', marginBottom: '6px' }}>
                  <Search
                    size={13}
                    style={{
                      position: 'absolute',
                      left: '10px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-muted)',
                      pointerEvents: 'none'
                    }}
                  />
                  <input
                    type="text"
                    value={activitySearchQuery}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setActivitySearchQuery(e.target.value)}
                    placeholder="Search activity..."
                    style={{
                      ...inputStyle,
                      height: '32px',
                      padding: '4px 28px 4px 30px',
                      fontSize: '12px',
                      borderRadius: '8px'
                    }}
                  />
                  {activitySearchQuery && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActivitySearchQuery('');
                      }}
                      style={{
                        position: 'absolute',
                        right: '8px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: 0,
                        display: 'inline-flex'
                      }}
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {/* Select All / Clear All Action Row */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '6px',
                    padding: '4px 6px 6px 6px',
                    borderBottom: '1px solid var(--border-color)',
                    marginBottom: '4px'
                  }}
                >
                  <button
                    type="button"
                    onClick={handleToggleSelectAllActivities}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '7px',
                      padding: '4px 6px',
                      borderRadius: '6px',
                      border: 'none',
                      background: isAllActivitiesSelected
                        ? (isDark ? 'rgba(6, 182, 212, 0.16)' : 'rgba(6, 182, 212, 0.1)')
                        : 'transparent',
                      color: isDark ? '#38BDF8' : '#0284C7',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer'
                    }}
                  >
                    <span
                      style={{
                        width: '14px',
                        height: '14px',
                        borderRadius: '4px',
                        border: `1.5px solid ${isAllActivitiesSelected ? '#06B6D4' : 'var(--border-color)'}`,
                        background: isAllActivitiesSelected ? '#06B6D4' : 'transparent',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#FFFFFF',
                        flexShrink: 0
                      }}
                    >
                      {isAllActivitiesSelected && <Check size={10} />}
                    </span>
                    <span>Select All</span>
                  </button>

                  <button
                    type="button"
                    disabled={selectedActivities.length === 0}
                    onClick={() => setSelectedActivities([])}
                    style={{
                      padding: '4px 8px',
                      borderRadius: '6px',
                      border: 'none',
                      background: 'transparent',
                      color:
                        selectedActivities.length === 0
                          ? 'var(--text-muted)'
                          : isDark
                            ? '#FCA5A5'
                            : '#DC2626',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: selectedActivities.length === 0 ? 'default' : 'pointer',
                      opacity: selectedActivities.length === 0 ? 0.5 : 1
                    }}
                  >
                    Clear All
                  </button>
                </div>

                {/* Scrollable Checkboxes Area */}
                <div style={{ maxHeight: '220px', overflowY: 'auto', paddingRight: '2px' }}>
                  {(() => {
                    const q = activitySearchQuery.trim().toLowerCase();
                    const filteredPredefined = PREDEFINED_ACTIVITIES.filter((a) =>
                      !q || a.toLowerCase().includes(q)
                    );
                    const filteredCustom = customActivities.filter((c) =>
                      !q || String(c.name || '').toLowerCase().includes(q)
                    );

                    if (filteredPredefined.length === 0 && filteredCustom.length === 0) {
                      return (
                        <div
                          style={{
                            padding: '14px 10px',
                            textAlign: 'center',
                            fontSize: '12px',
                            color: 'var(--text-muted)'
                          }}
                        >
                          No matching activities found.
                        </div>
                      );
                    }

                    return (
                      <>
                        {filteredPredefined.length > 0 && (
                          <>
                            <div
                              style={{
                                fontSize: '10px',
                                fontWeight: 800,
                                color: 'var(--text-muted)',
                                textTransform: 'uppercase',
                                letterSpacing: '0.6px',
                                padding: '4px 8px'
                              }}
                            >
                              Predefined Activities
                            </div>
                            {filteredPredefined.map((act) => {
                              const checked = selectedActivities.some(
                                (s) => s.toLowerCase() === act.toLowerCase()
                              );
                              const loadedCount = activityCountsMap[act.toLowerCase()]?.count;
                              return (
                                <button
                                  key={act}
                                  type="button"
                                  onClick={() => handleToggleActivity(act)}
                                  style={{
                                    width: '100%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '8px',
                                    padding: '7px 8px',
                                    borderRadius: '8px',
                                    border: 'none',
                                    background: checked
                                      ? (isDark ? 'rgba(6, 182, 212, 0.14)' : 'rgba(2, 132, 199, 0.08)')
                                      : 'transparent',
                                    color: 'var(--text-primary)',
                                    fontSize: '12px',
                                    fontWeight: checked ? 700 : 500,
                                    cursor: 'pointer',
                                    textAlign: 'left'
                                  }}
                                >
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                    <span
                                      style={{
                                        width: '14px',
                                        height: '14px',
                                        borderRadius: '4px',
                                        border: `1.5px solid ${checked ? '#06B6D4' : 'var(--border-color)'}`,
                                        background: checked ? '#06B6D4' : 'transparent',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: '#FFFFFF',
                                        flexShrink: 0
                                      }}
                                    >
                                      {checked && <Check size={10} />}
                                    </span>
                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                      {act}
                                    </span>
                                  </span>
                                  {checked && loadedCount !== undefined && (
                                    <span
                                      style={{
                                        fontSize: '11px',
                                        fontFamily: 'var(--font-mono)',
                                        fontWeight: 700,
                                        color: isDark ? '#67E8F9' : '#0284C7',
                                        flexShrink: 0
                                      }}
                                    >
                                      {formatNumber(loadedCount)}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </>
                        )}

                        {filteredCustom.length > 0 && (
                          <>
                            <div
                              style={{
                                height: '1px',
                                background: 'var(--border-color)',
                                margin: '4px 0'
                              }}
                            />
                            <div
                              style={{
                                fontSize: '10px',
                                fontWeight: 800,
                                color: 'var(--text-muted)',
                                textTransform: 'uppercase',
                                letterSpacing: '0.6px',
                                padding: '4px 8px'
                              }}
                            >
                              Custom Activities
                            </div>
                            {filteredCustom.map((c) => {
                              const checked = selectedActivities.some(
                                (s) => s.toLowerCase() === c.name.toLowerCase()
                              );
                              const customEntry = activityCountsMap[c.name.toLowerCase()];
                              return (
                                <div
                                  key={c.id || c.name}
                                  onClick={() => handleToggleActivity(c.name)}
                                  style={{
                                    width: '100%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '8px',
                                    padding: '6px 8px',
                                    borderRadius: '8px',
                                    background: checked
                                      ? (isDark ? 'rgba(139, 92, 246, 0.16)' : 'rgba(139, 92, 246, 0.08)')
                                      : 'transparent',
                                    color: 'var(--text-primary)',
                                    fontSize: '12px',
                                    fontWeight: checked ? 700 : 500,
                                    cursor: 'pointer',
                                    boxSizing: 'border-box'
                                  }}
                                >
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                    <span
                                      style={{
                                        width: '14px',
                                        height: '14px',
                                        borderRadius: '4px',
                                        border: `1.5px solid ${checked ? '#8B5CF6' : 'var(--border-color)'}`,
                                        background: checked ? '#8B5CF6' : 'transparent',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: '#FFFFFF',
                                        flexShrink: 0
                                      }}
                                    >
                                      {checked && <Check size={10} />}
                                    </span>
                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                      {c.name}
                                    </span>
                                  </span>
                                  {checked && (
                                    <input
                                      type="number"
                                      min="0"
                                      step="any"
                                      value={customEntry?.rawCount ?? String(customEntry?.count ?? 0)}
                                      onClick={(e) => e.stopPropagation()}
                                      onChange={(e) =>
                                        handleCustomActivityCountChange(c.name, e.target.value)
                                      }
                                      title="Custom activity count"
                                      style={{
                                        width: '72px',
                                        padding: '2px 6px',
                                        borderRadius: '6px',
                                        border: '1px solid var(--border-color)',
                                        background: 'var(--bg-input)',
                                        color: 'var(--text-primary)',
                                        fontFamily: 'var(--font-mono)',
                                        fontSize: '11.5px',
                                        fontWeight: 700,
                                        textAlign: 'right',
                                        flexShrink: 0
                                      }}
                                    />
                                  )}
                                </div>
                              );
                            })}
                          </>
                        )}
                      </>
                    );
                  })()}
                </div>

                <div
                  style={{
                    height: '1px',
                    background: 'var(--border-color)',
                    margin: '6px 0 4px 0'
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setIsActivityDropdownOpen(false);
                    setActivitySearchQuery('');
                    setAddActivityError('');
                    setShowAddActivityModal(true);
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 8px',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'transparent',
                    color: isDark ? '#93C5FD' : '#1D4ED8',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    textAlign: 'left'
                  }}
                >
                  <Plus size={14} />
                  <span>Add Custom Activity...</span>
                </button>
              </div>
            )}
          </div>

          {/* 4. Currency Selection */}
          <div>
            <label style={labelStyle} htmlFor="cost-currency-select">
              <Coins size={13} style={{ color: '#D97706' }} />
              <span>Currency</span>
            </label>
            <select
              id="cost-currency-select"
              value={selectedCurrency}
              onChange={(e) => handleCurrencyChange(e.target.value)}
              style={{
                ...inputStyle,
                cursor: 'pointer',
                background: 'var(--bg-dropdown, var(--bg-input))'
              }}
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
              {!CURRENCIES.some((c) => c.code === normalizedSelectedCurrency) && (
                <option value={normalizedSelectedCurrency}>
                  {normalizedSelectedCurrency}
                </option>
              )}
            </select>
          </div>

          {/* Add Activity & Refresh Buttons */}
          <button
            type="button"
            onClick={() => {
              setAddActivityError('');
              setShowAddActivityModal(true);
            }}
            style={{
              height: '38px',
              padding: '0 14px',
              borderRadius: '9px',
              border: isDark ? '1px solid rgba(59, 130, 246, 0.35)' : '1px solid #C7D2FE',
              background: isDark ? 'rgba(37, 99, 235, 0.18)' : '#EEF2FF',
              color: isDark ? '#93C5FD' : '#2563EB',
              fontWeight: 700,
              fontSize: '12.5px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              whiteSpace: 'nowrap',
              transition: 'all 0.16s ease'
            }}
          >
            <Plus size={14} />
            <span>Add Activity</span>
          </button>

          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={isRefreshing}
            title="Refresh all Activity Cost Tracking data"
            style={{
              height: '38px',
              padding: '0 14px',
              borderRadius: '9px',
              border: isDark ? '1px solid rgba(56, 189, 248, 0.35)' : '1px solid #BAE6FD',
              background: isDark ? 'rgba(14, 165, 233, 0.16)' : '#F0F9FF',
              color: isDark ? '#BAE6FD' : '#0F172A',
              fontWeight: 700,
              fontSize: '12.5px',
              cursor: isRefreshing ? 'not-allowed' : 'pointer',
              opacity: isRefreshing ? 0.7 : 1,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              whiteSpace: 'nowrap',
              transition: 'all 0.16s ease'
            }}
          >
            {isRefreshing ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* ==================== ENTRY / EDIT FORM BAR ==================== */}
      <form
        ref={entryFormRef}
        onSubmit={handleSaveEntry}
        style={{
          background: 'var(--bg-card)',
          borderRadius: '14px',
          border: editingRecordId ? '1.5px solid #0284C7' : '1px solid var(--border-color)',
          boxShadow: 'var(--shadow-card)',
          padding: '16px 20px'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
            marginBottom: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Activity size={17} style={{ color: '#06B6D4' }} />
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
              {editingRecordId ? 'Edit Activity Cost Entry' : 'Add Activity Cost Entry'}
            </h3>
            {editingRecordId && (
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '6px',
                  background: 'rgba(2, 132, 199, 0.14)',
                  color: isDark ? '#38BDF8' : '#0284C7'
                }}
              >
                Editing Record #{editingRecordId}
              </span>
            )}
          </div>

          {/* Right Side Badges: Exchange Rate Badge + Base Currency Badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={() => fetchExchangeRates(true)}
              disabled={isRefreshingRates}
              title={`Click to refresh exchange rate (${exchangeRateSource === 'live' ? 'Live' : 'Standard'})${sheetAvailabilityNote ? ` • ${sheetAvailabilityNote}` : ''}`}
              style={{
                padding: '5px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: isDark ? 'rgba(15, 23, 42, 0.6)' : '#F1F5F9',
                color: 'var(--text-primary)',
                fontSize: '12px',
                fontWeight: 700,
                cursor: isRefreshingRates ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <span>
                {currencyMeta.code === 'INR'
                  ? '1 INR = 1.00 INR'
                  : `1 ${currencyMeta.code} = ₹${formatExchangeRate(currentExchangeRate)}`}
              </span>
            </button>
            <span
              style={{
                padding: '5px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: isDark ? 'rgba(15, 23, 42, 0.4)' : '#F8FAFC',
                color: 'var(--text-muted)',
                fontSize: '11.5px',
                fontWeight: 600
              }}
            >
              Base currency
            </span>
          </div>
        </div>

        <style>{`
          .activity-cost-entry-grid {
            display: grid;
            grid-template-columns: minmax(125px, 1.05fr) minmax(82px, 0.65fr) minmax(100px, 0.8fr) minmax(125px, 0.95fr) minmax(125px, 0.95fr) minmax(145px, 1.1fr) auto auto;
            gap: 10px;
            align-items: end;
          }
          @media (max-width: 1599px) {
            .activity-cost-entry-grid {
              grid-template-columns: minmax(100px, 1fr) minmax(66px, 0.62fr) minmax(78px, 0.72fr) minmax(94px, 0.85fr) minmax(98px, 0.88fr) minmax(112px, 0.96fr) auto auto;
              gap: 8px;
            }
          }
          @media (max-width: 1199px) {
            .activity-cost-entry-grid {
              grid-template-columns: repeat(auto-fit, minmax(138px, 1fr)) !important;
            }
          }
        `}</style>
        <div className="activity-cost-entry-grid">
          {/* Description Column */}
          <div>
            <label style={labelStyle} htmlFor="cost-desc-input">
              Description
            </label>
            <input
              id="cost-desc-input"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={!isCustomSelected ? 'Sheets' : 'Enter description...'}
              style={inputStyle}
            />
          </div>

          {/* Quantity / Total Selected Count Column */}
          <div>
            <div style={{ ...labelStyle, justifyContent: 'space-between' }}>
              <label htmlFor="cost-qty-input">Total Count</label>
              {selectedActivities.some((a) => isPredefinedOrAllActivity(a)) && (
                <button
                  type="button"
                  title="Refresh Actual Correct Sheet Counts"
                  onClick={() =>
                    fetchAutoSheetCountsBatch(
                      selectedProject,
                      selectedMonth,
                      selectedActivities,
                      activeProjectMeta?.dashboard_id || null,
                      false
                    )
                  }
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    color: '#0284C7',
                    display: 'inline-flex',
                    alignItems: 'center'
                  }}
                >
                  {isFetchingQty ? (
                    <Loader2 size={12} className="spin" />
                  ) : (
                    <RefreshCw size={12} />
                  )}
                </button>
              )}
            </div>
            <input
              id="cost-qty-input"
              type="number"
              min="0"
              step="any"
              readOnly
              value={qty}
              onChange={(e) => handleQtyChange(e.target.value)}
              placeholder="0"
              style={{
                ...inputStyle,
                fontFamily: 'var(--font-mono)',
                opacity: isFetchingQty ? 0.65 : 1,
                cursor: 'default'
              }}
            />
          </div>

          {/* Rate (INR) Column */}
          <div>
            <label style={labelStyle} htmlFor="cost-rate-input">
              Rate (INR)
            </label>
            <div style={{ position: 'relative' }}>
              <span
                style={{
                  position: 'absolute',
                  left: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  fontSize: '12px',
                  fontWeight: 700,
                  color: 'var(--text-muted)',
                  pointerEvents: 'none'
                }}
              >
                ₹
              </span>
              <input
                id="cost-rate-input"
                type="number"
                min="0"
                step="any"
                value={rate}
                onKeyDown={(e) => {
                  if (e.key === '-' || e.key === 'e' || e.key === 'E') {
                    e.preventDefault();
                  }
                }}
                onChange={(e) => handleRateChange(e.target.value)}
                placeholder="0"
                style={{
                  ...inputStyle,
                  fontFamily: 'var(--font-mono)',
                  paddingLeft: '26px'
                }}
              />
            </div>
          </div>

          {/* Read-only Converted Rate (Display-only: Rate INR / Exchange Rate) */}
          <div>
            <label style={labelStyle}>Converted Rate</label>
            <div
              title={
                normalizedSelectedCurrency === 'INR'
                  ? 'Base Currency (INR) selected — equals Rate (INR)'
                  : `Rate (INR) ÷ Exchange Rate (1 ${currencyMeta.code} = ₹${formatExchangeRate(currentExchangeRate)})`
              }
              style={{
                padding: '9px 10px',
                borderRadius: '10px',
                background: isDark ? 'rgba(56, 189, 248, 0.12)' : '#EFF6FF',
                border: isDark ? '1px solid rgba(56, 189, 248, 0.3)' : '1px solid #BFDBFE',
                color: isDark ? '#7DD3FC' : '#1D4ED8',
                fontSize: '13px',
                fontWeight: 800,
                fontFamily: 'var(--font-mono)',
                textAlign: 'right',
                whiteSpace: 'nowrap',
                boxSizing: 'border-box'
              }}
            >
              {formatConvertedRateDisplay(liveConvertedRate, normalizedSelectedCurrency)}
            </div>
          </div>

          {/* Live Total Amount (INR) = Qty * Rate (INR) */}
          <div>
            <label style={labelStyle}>Total Amount (INR)</label>
            <div
              style={{
                padding: '9px 12px',
                borderRadius: '10px',
                background: isDark ? 'rgba(16, 185, 129, 0.14)' : 'rgba(16, 185, 129, 0.08)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                color: isDark ? '#6EE7B7' : '#047857',
                fontSize: '13.5px',
                fontWeight: 800,
                fontFamily: 'var(--font-mono)',
                textAlign: 'right',
                whiteSpace: 'nowrap'
              }}
            >
              {formatMoney(liveTotal, 'INR')}
            </div>
          </div>

          {/* Read-only Converted Amount (Selected Currency) */}
          <div>
            <label style={labelStyle}>
              {normalizedSelectedCurrency !== 'INR' ? `Converted Amount (${currencyMeta.code})` : 'Converted Amount'}
            </label>
            <div
              title={`Selected Currency: ${currencyMeta.symbol} ${currencyMeta.code} | Exchange Rate Used: 1 ${currencyMeta.code} = ₹${formatExchangeRate(currentExchangeRate)}`}
              style={{
                padding: '9px 12px',
                borderRadius: '9px',
                background: isDark ? 'rgba(217, 119, 6, 0.18)' : '#FFEDD5',
                border: isDark ? '1px solid rgba(251, 191, 36, 0.35)' : '1px solid #FED7AA',
                color: isDark ? '#FBBF24' : '#B45309',
                fontSize: '13.5px',
                fontWeight: 800,
                fontFamily: 'var(--font-mono)',
                textAlign: 'right',
                whiteSpace: 'nowrap'
              }}
            >
              {formatConvertedFieldDisplay(liveConvertedTotal, normalizedSelectedCurrency)}
            </div>
          </div>

          {/* Save Entry / Update Entry Button */}
          <button
            type="submit"
            disabled={isSavingRecord || selectedActivities.length === 0}
            title={selectedActivities.length === 0 ? 'Select at least one activity to save' : ''}
            style={{
              height: '38px',
              padding: '0 16px',
              borderRadius: '9px',
              border: 'none',
              background: 'linear-gradient(180deg, #2563EB 0%, #1D4ED8 100%)',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: '13px',
              cursor: isSavingRecord || selectedActivities.length === 0 ? 'not-allowed' : 'pointer',
              opacity: isSavingRecord || selectedActivities.length === 0 ? 0.65 : 1,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              boxShadow: '0 2px 8px rgba(37, 99, 235, 0.25)',
              whiteSpace: 'nowrap'
            }}
          >
            {isSavingRecord ? <Loader2 size={14} className="spin" /> : <Save size={14} />}
            <span>
              {isSavingRecord
                ? (editingRecordId ? 'Updating...' : 'Saving...')
                : (editingRecordId ? 'Update Entry' : 'Save Entry')}
            </span>
          </button>

          {/* Reset Button */}
          <button
            type="button"
            onClick={editingRecordId ? handleCancelEdit : handleResetEntry}
            style={{
              height: '38px',
              padding: '0 14px',
              borderRadius: '9px',
              border: '1px solid var(--border-color)',
              background: isDark ? 'rgba(148, 163, 184, 0.12)' : '#F8FAFC',
              color: 'var(--text-primary)',
              fontWeight: 700,
              fontSize: '12.5px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              whiteSpace: 'nowrap'
            }}
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>
        </div>
      </form>

      {/* ==================== COST TRACKING RECORDS GRID ==================== */}
      <div
        style={{
          background: 'var(--bg-card)',
          borderRadius: '14px',
          border: '1px solid var(--border-color)',
          boxShadow: 'var(--shadow-card)',
          overflow: 'hidden'
        }}
      >
        <div
          className="act-cost-records-toolbar"
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Layers size={17} style={{ color: '#0284C7' }} />
            <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 800, color: 'var(--text-primary)' }}>
              Cost Tracking Records
            </h3>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {/* Search Box */}
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: '10px',
                  color: 'var(--text-muted)',
                  pointerEvents: 'none'
                }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search records"
                aria-label="Search records"
                className="act-cost-search-input"
                style={{
                  width: '215px',
                  height: '34px',
                  padding: '0 10px 0 31px',
                  borderRadius: '9px',
                  border: '1px solid var(--border-color)',
                  background: isDark ? 'var(--bg-input)' : '#F8FAFC',
                  color: 'var(--text-primary)',
                  fontSize: '12.5px',
                  fontWeight: 500,
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Excel Export Button */}
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isExportingExcel || filteredRecords.length === 0}
              style={{
                height: '34px',
                padding: '0 12px',
                borderRadius: '9px',
                border: isDark ? '1px solid rgba(22, 163, 74, 0.35)' : '1px solid #BBF7D0',
                background: isDark ? 'rgba(22, 163, 74, 0.16)' : '#F0FDF4',
                color: isDark ? '#4ADE80' : '#15803D',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: isExportingExcel || filteredRecords.length === 0 ? 'not-allowed' : 'pointer',
                opacity: filteredRecords.length === 0 ? 0.55 : 1,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap'
              }}
            >
              {isExportingExcel ? <Loader2 size={13} className="spin" /> : <FileSpreadsheet size={14} />}
              <span>Excel</span>
            </button>

            {/* PDF Export Button */}
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf || filteredRecords.length === 0}
              style={{
                height: '34px',
                padding: '0 12px',
                borderRadius: '9px',
                border: isDark ? '1px solid rgba(220, 38, 38, 0.35)' : '1px solid #FECACA',
                background: isDark ? 'rgba(220, 38, 38, 0.16)' : '#FEF2F2',
                color: isDark ? '#F87171' : '#DC2626',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: isExportingPdf || filteredRecords.length === 0 ? 'not-allowed' : 'pointer',
                opacity: filteredRecords.length === 0 ? 0.55 : 1,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap'
              }}
            >
              {isExportingPdf ? <Loader2 size={13} className="spin" /> : <FileText size={14} />}
              <span>PDF</span>
            </button>
          </div>
        </div>

        <div className="act-cost-table-scroll" style={{ overflowX: 'auto' }}>
          <table
            className="act-cost-records-table"
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '12.5px',
              textAlign: 'left'
            }}
          >
            <thead>
              <tr
                style={{
                  background: isDark ? 'rgba(15, 23, 42, 0.55)' : '#F8FAFC',
                  borderBottom: '1px solid var(--border-color)',
                  color: 'var(--text-muted)',
                  fontSize: '10.5px',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px'
                }}
              >
                <th style={{ padding: '11px 12px' }}>Month</th>
                <th style={{ padding: '11px 12px' }}>Project</th>
                <th style={{ padding: '11px 12px' }}>Activities</th>
                <th style={{ padding: '11px 12px' }}>Individual Counts</th>
                <th style={{ padding: '11px 12px', textAlign: 'right' }}>Total Count</th>
                <th style={{ padding: '11px 12px', textAlign: 'center' }}>Currency</th>
                <th style={{ padding: '11px 12px' }}>Description</th>
                <th style={{ padding: '11px 12px', textAlign: 'right' }}>Rate (INR)</th>
                <th style={{ padding: '11px 12px', textAlign: 'right' }}>Amount (INR)</th>
                <th style={{ padding: '11px 12px', textAlign: 'right' }}>Converted Amount</th>
                <th style={{ padding: '11px 12px' }}>Created Date</th>
                <th style={{ padding: '11px 12px', textAlign: 'center', width: '110px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoadingRecords ? (
                <tr>
                  <td colSpan={12} style={{ padding: '42px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                      <Loader2 size={18} className="spin" />
                      <span>Loading cost tracking records...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={12} style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                      No cost entries recorded for {activeGridFilters.project} ({activeGridFilters.month} • {activeGridFilters.activity})
                    </div>
                    
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => {
                  const isEditingThis = editingRecordId === rec.id;
                  const recActs = dedupeActivities(
                    Array.isArray(rec.activities) && rec.activities.length > 0
                      ? rec.activities
                      : [rec.activity_name]
                  );
                  const recCountsList =
                    Array.isArray(rec.activity_counts) && rec.activity_counts.length > 0
                      ? rec.activity_counts
                      : [{ activity_name: rec.activity_name, count: rec.qty }];
                  const individualCountsDisplay = recCountsList
                    .map((c) => formatNumber(Number(c.count || 0)))
                    .join(' + ');
                  const individualCountsTooltip = recCountsList
                    .map((c) => `${c.activity_name}: ${formatNumber(Number(c.count || 0))}`)
                    .join('\n');
                  const qVal = Number(rec.qty || 0);
                  const rVal = Number(rec.rate || 0);
                  const rowCurr = normalizeCurrencyCode(rec.currency);
                  const parsedTotalInr = Number(rec.total);
                  const rowTotalInr = Number.isFinite(parsedTotalInr)
                    ? Math.round(parsedTotalInr * 100) / 100
                    : Math.round(qVal * rVal * 100) / 100;
                  const parsedConv = Number(rec.converted_amount);
                  const rowConverted =
                    rec.converted_amount != null && Number.isFinite(parsedConv) && (parsedConv > 0 || rowTotalInr === 0)
                      ? Math.round(parsedConv * 100) / 100
                      : convertInrToCurrency(rowTotalInr, rowCurr, exchangeRatesMap);

                  return (
                    <tr
                      key={rec.id}
                      style={{
                        borderBottom: '1px solid var(--border-color)',
                        background: isEditingThis
                          ? (isDark ? 'rgba(2, 132, 199, 0.14)' : 'rgba(2, 132, 199, 0.07)')
                          : 'transparent'
                      }}
                    >
                      <td style={{ padding: '11px 12px', fontWeight: 500, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                        {rec.month_name}
                      </td>
                      <td style={{ padding: '11px 12px', fontWeight: 700, color: '#2563EB', whiteSpace: 'nowrap' }}>
                        {rec.project_name}
                      </td>
                      <td style={{ padding: '11px 12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span>{recActs.join(', ')}</span>
                          {rec.is_custom && (
                            <span
                              style={{
                                fontSize: '10px',
                                fontWeight: 700,
                                padding: '2px 7px',
                                borderRadius: '6px',
                                background: isDark ? 'rgba(139, 92, 246, 0.2)' : 'rgba(139, 92, 246, 0.1)',
                                color: isDark ? '#C4B5FD' : '#7C3AED'
                              }}
                            >
                              Custom
                            </span>
                          )}
                        </div>
                      </td>
                      <td
                        title={individualCountsTooltip}
                        style={{
                          padding: '11px 12px',
                          fontSize: '12px',
                          fontWeight: 500,
                          color: 'var(--text-secondary)'
                        }}
                      >
                        {individualCountsDisplay}
                      </td>
                      <td style={{ padding: '11px 12px', textAlign: 'right', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {formatNumber(qVal)}
                      </td>
                      <td style={{ padding: '11px 12px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: 700,
                            padding: '3px 9px',
                            borderRadius: '8px',
                            background: isDark ? 'rgba(217, 119, 6, 0.18)' : '#FFF7ED',
                            color: isDark ? '#FBBF24' : '#C2410C'
                          }}
                        >
                          {rowCurr}
                        </span>
                      </td>
                      <td style={{ padding: '11px 12px', color: 'var(--text-secondary)' }}>
                        {rec.description || '-'}
                      </td>
                      <td style={{ padding: '11px 12px', textAlign: 'right', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                        {formatMoney(rVal, 'INR')}
                      </td>
                      <td
                        style={{
                          padding: '11px 12px',
                          textAlign: 'right',
                          fontWeight: 800,
                          color: isDark ? '#6EE7B7' : '#15803D',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {formatMoney(rowTotalInr, 'INR')}
                      </td>
                      <td
                        style={{
                          padding: '11px 12px',
                          textAlign: 'right',
                          fontWeight: 800,
                          color: isDark ? '#FBBF24' : '#C2410C',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {formatMoney(rowConverted, rowCurr)}
                      </td>
                      <td style={{ padding: '11px 12px', fontSize: '11.5px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        {formatISTDateTime(rec.created_at)}
                      </td>
                      <td style={{ padding: '11px 12px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <button
                            type="button"
                            title="Edit record"
                            onClick={() => handleEditRecord(rec)}
                            style={{
                              padding: '4px 9px',
                              borderRadius: '7px',
                              border: isDark ? '1px solid rgba(59, 130, 246, 0.3)' : '1px solid #BFDBFE',
                              background: isDark ? 'rgba(37, 99, 235, 0.16)' : '#EFF6FF',
                              color: isDark ? '#60A5FA' : '#2563EB',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11.5px',
                              fontWeight: 700
                            }}
                          >
                            <Edit3 size={12} />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            title="Delete record"
                            disabled={deletingRowId === rec.id}
                            onClick={() => setRecordPendingDelete(rec)}
                            style={{
                              padding: '5px',
                              borderRadius: '7px',
                              border: isDark ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid #FECACA',
                              background: isDark ? 'rgba(239, 68, 68, 0.14)' : '#FEF2F2',
                              color: '#EF4444',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                          >
                            {deletingRowId === rec.id ? (
                              <Loader2 size={13} className="spin" />
                            ) : (
                              <Trash2 size={13} />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {filteredRecords.length > 0 && (
              <tfoot>
                <tr
                  style={{
                    background: isDark ? 'rgba(15, 23, 42, 0.7)' : '#F1F5F9',
                    borderTop: '1.5px solid var(--border-color)',
                    fontWeight: 800
                  }}
                >
                  <td colSpan={4} style={{ padding: '12px 12px', color: 'var(--text-primary)' }}>
                    Total ({filteredRecords.length} {filteredRecords.length === 1 ? 'Entry' : 'Entries'})
                  </td>
                  <td
                    style={{
                      padding: '12px 12px',
                      textAlign: 'right',
                      color: isDark ? '#38BDF8' : '#2563EB'
                    }}
                  >
                    {formatNumber(summaryStats.totalQty)}
                  </td>
                  <td colSpan={2} />
                  <td style={{ padding: '12px 12px', textAlign: 'right', color: 'var(--text-muted)' }}>
                    —
                  </td>
                  <td
                    style={{
                      padding: '12px 12px',
                      textAlign: 'right',
                      fontSize: '13.5px',
                      color: isDark ? '#6EE7B7' : '#15803D',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {formatMoney(summaryStats.grandTotalInr, 'INR')}
                  </td>
                  <td
                    style={{
                      padding: '12px 12px',
                      textAlign: 'right',
                      fontSize: '12.5px',
                      color: isDark ? '#FBBF24' : '#C2410C',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '1px' }}>
                      {summaryStats.convertedTotals.length === 0 ? (
                        <span>{formatMoney(0, normalizedSelectedCurrency)}</span>
                      ) : (
                        summaryStats.convertedTotals.map((t) => (
                          <span key={t.currency}>
                            {t.currency} {formatCurrencyValueOnly(t.amount, t.currency)}
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* ==================== ADD CUSTOM ACTIVITY MODAL ==================== */}
      {showAddActivityModal && typeof document !== 'undefined' && createPortal(
        <div
          style={modalBackdropStyle}
          onClick={() => !isCreatingActivity && setShowAddActivityModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-custom-activity-title"
            onClick={(e) => e.stopPropagation()}
            style={getModalCardStyle(440)}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '16px' }}>
              <h3 id="add-custom-activity-title" style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)' }}>
                Add Custom Activity
              </h3>
              <button
                type="button"
                onClick={() => setShowAddActivityModal(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '4px',
                  flexShrink: 0
                }}
              >
                <X size={18} />
              </button>
            </div>

            {addActivityError && (
              <div
                role="alert"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  marginBottom: '14px',
                  background: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  color: isDark ? '#FCA5A5' : '#B91C1C',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  overflowWrap: 'anywhere',
                  wordBreak: 'break-word'
                }}
              >
                <AlertCircle size={15} style={{ flexShrink: 0 }} />
                <span>{addActivityError}</span>
              </div>
            )}

            <form onSubmit={handleCreateCustomActivity} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ minWidth: 0 }}>
                <label style={labelStyle} htmlFor="custom-act-name">
                  Activity Name *
                </label>
                <input
                  id="custom-act-name"
                  type="text"
                  autoFocus
                  value={newActivityName}
                  onChange={(e) => {
                    setNewActivityName(e.target.value);
                    if (addActivityError) setAddActivityError('');
                  }}
                  placeholder="e.g., Isometric Re-work / Site Support"
                  style={inputStyle}
                />
              </div>

              <div style={{ minWidth: 0 }}>
                <label style={labelStyle} htmlFor="custom-act-desc">
                  Default Description (Optional)
                </label>
                <input
                  id="custom-act-desc"
                  type="text"
                  value={newActivityDefaultDesc}
                  onChange={(e) => setNewActivityDefaultDesc(e.target.value)}
                  placeholder="e.g., Sheets, Hours, Spools"
                  style={inputStyle}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setShowAddActivityModal(false)}
                  style={{
                    padding: '9px 16px',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    background: 'transparent',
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
                  disabled={isCreatingActivity}
                  style={{
                    padding: '9px 18px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'var(--gradient-primary)',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: isCreatingActivity ? 'wait' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  {isCreatingActivity ? <Loader2 size={14} className="spin" /> : <Plus size={14} />}
                  <span>Save Activity</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ==================== DELETE CONFIRMATION MODAL ==================== */}
      {recordPendingDelete && typeof document !== 'undefined' && createPortal(
        <div
          style={modalBackdropStyle}
          onClick={() => deletingRowId !== recordPendingDelete.id && setRecordPendingDelete(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-cost-record-title"
            onClick={(e) => e.stopPropagation()}
            style={getModalCardStyle(430)}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    background: 'rgba(239, 68, 68, 0.14)',
                    color: '#EF4444',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  <Trash2 size={18} />
                </div>
                <h3
                  id="delete-cost-record-title"
                  style={{ margin: 0, fontSize: '16.5px', fontWeight: 800, color: 'var(--text-primary)', overflowWrap: 'anywhere' }}
                >
                  Delete Activity Cost Record
                </h3>
              </div>
              <button
                type="button"
                disabled={deletingRowId === recordPendingDelete.id}
                onClick={() => setRecordPendingDelete(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: deletingRowId === recordPendingDelete.id ? 'not-allowed' : 'pointer',
                  padding: '4px',
                  flexShrink: 0
                }}
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ margin: '0 0 14px 0', fontSize: '13.5px', color: 'var(--text-secondary)', fontWeight: 500 }}>
              Are you sure you want to delete this record?
            </p>

            <div
              style={{
                padding: '12px 14px',
                borderRadius: '12px',
                background: 'var(--bg-input)',
                border: '1px solid var(--border-color)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                marginBottom: '14px',
                fontSize: '13px',
                minWidth: 0
              }}
            >
              <div style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>Project: </span>
                <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{recordPendingDelete.project_name}</span>
              </div>
              <div style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>Activity: </span>
                <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{recordPendingDelete.activity_name}</span>
              </div>
            </div>

            <p style={{ margin: '0 0 18px 0', fontSize: '12.5px', color: isDark ? '#FCA5A5' : '#DC2626', fontWeight: 600 }}>
              This action cannot be undone.
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: '10px' }}>
              <button
                type="button"
                disabled={deletingRowId === recordPendingDelete.id}
                onClick={() => setRecordPendingDelete(null)}
                style={{
                  padding: '9px 16px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  background: 'transparent',
                  color: 'var(--text-secondary)',
                  fontWeight: 600,
                  fontSize: '13px',
                  cursor: deletingRowId === recordPendingDelete.id ? 'not-allowed' : 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingRowId === recordPendingDelete.id}
                onClick={() => handleDeleteRow(recordPendingDelete.id)}
                style={{
                  padding: '9px 18px',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#EF4444',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: deletingRowId === recordPendingDelete.id ? 'wait' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                {deletingRowId === recordPendingDelete.id ? (
                  <Loader2 size={14} className="spin" />
                ) : (
                  <Trash2 size={14} />
                )}
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
