import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Globe,
  Headphones,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Plus,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  COPILOT_EXTRA_COPY,
  COPILOT_PERMISSION_LABELS,
  COPILOT_QUICK_PROMPTS,
  COPILOT_SLASH_COMMANDS,
  COPILOT_UI_COPY,
  LANG_SHORT_LABEL,
  SUPPORTED_COPILOT_LANGS,
  detectMessageLang,
  isRtlLang,
  normalizeCopilotLang,
} from '../../../shared/copilotLang';
import type {
  CopilotLang,
  CopilotMessage,
  CopilotVeracity,
  Lang,
} from '../../../shared/types';
import { useCopilot } from '../../lib/copilot';
import { getGuideForView, getViewLabel } from '../../lib/copilotGuides';
import { useCopilotVoice } from '../../lib/useCopilotVoice';

interface CopilotPanelProps {
  lang: Lang;
  compact?: boolean;
  onClose?: () => void;
  onAfterNavigate?: () => void;
}

function renderFormattedText(text: string): React.ReactNode {
  const lines = String(text || '').split('\n');
  return lines.map((line, lineIdx) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <React.Fragment key={lineIdx}>
        {tokens.map((tok, i) => {
          if (tok.startsWith('**') && tok.endsWith('**')) {
            return (
              <strong key={i} className="font-semibold text-slate-900 dark:text-white">
                {tok.slice(2, -2)}
              </strong>
            );
          }
          if (tok.startsWith('`') && tok.endsWith('`')) {
            return (
              <code
                key={i}
                className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700/80 font-mono text-[11px]"
              >
                {tok.slice(1, -1)}
              </code>
            );
          }
          return <span key={i}>{tok}</span>;
        })}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

function VeracityTag({
  veracity,
  ui,
}: {
  veracity?: CopilotVeracity;
  ui: (typeof COPILOT_UI_COPY)[CopilotLang];
}) {
  if (!veracity) return null;
  if (veracity === 'measured') {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        {ui.measured}
      </span>
    );
  }
  if (veracity === 'correlated') {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-400">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        {ui.correlated}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
      <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
      {ui.notMeasured}
    </span>
  );
}

const DATA_VIEWS_NEEDING_SITE = new Set([
  'analytics',
  'searchControl',
  'comparator',
  'comparateur',
  'audit',
  'keywords',
  'competitors',
  'surveillance',
  'media',
  'innovations',
  'specialty',
]);

export function CopilotPanel({ lang, compact = false, onClose, onAfterNavigate }: CopilotPanelProps) {
  const copilot = useCopilot();
  const baseLang = normalizeCopilotLang(lang, 'fr');
  const activeDisplayLang: CopilotLang =
    copilot.lockedLang !== 'auto'
      ? copilot.lockedLang
      : copilot.activeReplyLang || baseLang;
  const ui = COPILOT_UI_COPY[activeDisplayLang] || COPILOT_UI_COPY.fr;
  const extraCopy = COPILOT_EXTRA_COPY[activeDisplayLang] || COPILOT_EXTRA_COPY.fr;
  const voice = useCopilotVoice(activeDisplayLang, copilot.permissions.voiceSpeed || 1.0);

  const [input, setInput] = useState('');
  const [showPerms, setShowPerms] = useState(false);
  const [showSessions, setShowSessions] = useState(false);
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [sessionSearch, setSessionSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastAutoReadIdRef = useRef<string | null>(null);
  const pendingVoiceRef = useRef(false);

  // Instant (<1ms) live language preview as user types
  const liveInputLang: CopilotLang = useMemo(() => {
    if (copilot.lockedLang !== 'auto') return copilot.lockedLang;
    if (!input.trim() || input.trim().startsWith('/')) return activeDisplayLang;
    return detectMessageLang(input, activeDisplayLang);
  }, [activeDisplayLang, copilot.lockedLang, input]);
  const liveUi = COPILOT_UI_COPY[liveInputLang] || ui;

  // Slash command matches when typing "/"
  const slashMatches = useMemo(() => {
    if (!input.startsWith('/')) return [];
    const q = input.trim().toLowerCase();
    return COPILOT_SLASH_COMMANDS.filter(
      (c) =>
        c.cmd.toLowerCase().includes(q) ||
        (c.label[activeDisplayLang] || c.label.fr).toLowerCase().includes(q.slice(1))
    );
  }, [activeDisplayLang, input]);

  // Use summaries so lazily-loaded sessions are always listed
  const historyItems = useMemo(() => {
    if (copilot.sessionSummaries.length > 0) return copilot.sessionSummaries;
    return copilot.sessions.map((s) => ({
      id: s.id,
      title: s.title,
      messageCount: s.messages.length,
      lastMessagePreview: s.messages[s.messages.length - 1]?.text || '',
    }));
  }, [copilot.sessionSummaries, copilot.sessions]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [copilot.messages.length, copilot.sending, copilot.briefing]);

  useEffect(() => {
    if (
      copilot.permissions.autoReadVoice &&
      copilot.lastSpokenCandidate &&
      copilot.lastSpokenCandidate.id !== lastAutoReadIdRef.current
    ) {
      lastAutoReadIdRef.current = copilot.lastSpokenCandidate.id;
      voice.speak(
        copilot.lastSpokenCandidate.id,
        copilot.lastSpokenCandidate.text,
        undefined,
        copilot.lastSpokenCandidate.lang || activeDisplayLang
      );
    }
  }, [activeDisplayLang, copilot.lastSpokenCandidate, copilot.permissions.autoReadVoice, voice]);

  const handleSubmit = async (e?: React.FormEvent, textOverride?: string, kind?: 'text' | 'voice') => {
    e?.preventDefault();
    const msg = (textOverride ?? input).trim();
    if (!msg || copilot.sending) return;
    const finalKind: 'text' | 'voice' = kind ?? (pendingVoiceRef.current ? 'voice' : 'text');
    pendingVoiceRef.current = false;
    voice.clearTranscript();
    if (!textOverride) setInput('');
    await copilot.sendMessage(msg, finalKind);
  };

  const handleMicToggle = () => {
    if (voice.listening) {
      voice.stopListening();
      if (voice.transcript.trim()) {
        pendingVoiceRef.current = true;
        setInput((prev) => (prev ? `${prev} ${voice.transcript.trim()}` : voice.transcript.trim()));
      }
      return;
    }
    voice.startListening(
      (finalText) => {
        pendingVoiceRef.current = true;
        setInput(finalText);
      },
      liveInputLang
    );
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(String(text || '').replace(/\*\*/g, '')).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
  };

  const handleBriefing = async () => {
    const res = await copilot.fetchBriefing();
    if (res?.spokenScript && voice.ttsSupported) {
      voice.speak(`brief_${res.generatedAt}`, res.spokenScript, undefined, activeDisplayLang);
    }
  };

  const handleNavigateLink = (view: string, siteId?: string) => {
    copilot.navigateTo(view, siteId);
    onAfterNavigate?.();
  };

  const quickPrompts = COPILOT_QUICK_PROMPTS[activeDisplayLang] || COPILOT_QUICK_PROMPTS.fr;

  return (
    <div
      className={`flex flex-col bg-white dark:bg-[#0D1320] ${
        compact ? 'h-full' : 'rounded-2xl border border-slate-200 dark:border-slate-800 h-[620px]'
      } overflow-hidden`}
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/60 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-teal-600/15 border border-teal-500/30 flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white truncate">
                {copilot.brandName}
              </h3>
              <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 shrink-0">
                {ui.internalBadge}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {ui.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Tone toggle */}
          <div className="hidden sm:flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-900 mr-1">
            {(['simple', 'expert'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => copilot.setTone(t)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  copilot.tone === t
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t === 'simple' ? ui.simpleTone : ui.expertTone}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleBriefing}
            disabled={copilot.briefingLoading}
            title={extraCopy.briefingTooltip}
            className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 text-[11px] font-medium"
          >
            {copilot.briefingLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Headphones className="w-3.5 h-3.5 text-teal-500" />
            )}
            {!compact && <span>{extraCopy.briefingBtn}</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowPerms((v) => !v);
              setShowSessions(false);
            }}
            title={ui.permsTitle}
            className={`w-8 h-8 rounded-lg border inline-flex items-center justify-center transition-colors ${
              showPerms
                ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/40 text-teal-600'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => copilot.startNewSession()}
            title={ui.newConversation}
            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={ui.closeLabel}
              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Sub-bar: session switcher + voice speed */}
      <div className="px-4 py-1.5 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-[11px] bg-white dark:bg-[#0D1320] shrink-0">
        <button
          type="button"
          onClick={() => {
            setShowSessions((v) => !v);
            setShowPerms(false);
          }}
          className="text-slate-500 hover:text-slate-900 dark:hover:text-white font-medium truncate"
        >
          {historyItems.length > 0 ? `${ui.history} (${historyItems.length})` : ui.newConversation}
        </button>

        {voice.ttsSupported && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                copilot.updatePermissions({ autoReadVoice: !copilot.permissions.autoReadVoice })
              }
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium ${
                copilot.permissions.autoReadVoice
                  ? 'border-teal-500/40 bg-teal-50 dark:bg-teal-950/30 text-teal-700 dark:text-teal-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500'
              }`}
            >
              {copilot.permissions.autoReadVoice ? (
                <Volume2 className="w-3 h-3" />
              ) : (
                <VolumeX className="w-3 h-3" />
              )}
              <span>{ui.autoVoice}</span>
            </button>
            <select
              aria-label="Voice speed"
              value={voice.speed}
              onChange={(e) => {
                const next = Number(e.target.value);
                voice.setSpeed(next);
                copilot.updatePermissions({ voiceSpeed: next });
              }}
              className="rounded border border-slate-200 dark:border-slate-700 bg-transparent px-1 py-0.5 font-mono text-[10px] text-slate-600 dark:text-slate-300"
            >
              <option value={0.85}>0.85x</option>
              <option value={1}>1.0x</option>
              <option value={1.2}>1.2x</option>
              <option value={1.4}>1.4x</option>
            </select>
          </div>
        )}
      </div>

      {/* Contextual "You are here" + Non-intrusive GPS trigger */}
      <div className="px-4 py-1.5 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 bg-teal-50/40 dark:bg-teal-950/15 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0 text-[11px] text-slate-600 dark:text-slate-300">
          <Compass className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
          <span className="truncate">
            <span className="text-slate-400">{ui.youAreHere} </span>
            <strong className="font-semibold text-slate-800 dark:text-slate-100">
              {getViewLabel(copilot.activeView, activeDisplayLang)}
            </strong>
          </span>
        </div>
        {copilot.permissions.visualGuideEnabled !== false && (
          <button
            type="button"
            onClick={() => {
              const guideId =
                copilot.onboarding.sitesCount === 0 && copilot.activeView === 'overview'
                  ? 'onboarding'
                  : getGuideForView(copilot.activeView);
              copilot.startGuide(guideId, copilot.activeView);
              onAfterNavigate?.();
            }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-teal-500/35 bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 hover:bg-teal-600 hover:text-white text-[10px] font-semibold transition-colors shrink-0 whitespace-nowrap"
          >
            <span>{ui.guideMeHere}</span>
            <ArrowRight className="w-2.5 h-2.5" />
          </button>
        )}
      </div>

      {/* Subtle onboarding progress strip when no site is configured yet */}
      {copilot.onboarding.sitesCount === 0 && (
        <div className="px-4 py-1.5 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-[10px] bg-white dark:bg-[#0D1320] shrink-0">
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 truncate">
            <span className="font-semibold text-teal-600 dark:text-teal-400">{ui.setupLabel}</span>
            <span>
              {DATA_VIEWS_NEEDING_SITE.has(copilot.activeView) ? extraCopy.emptySectionNudge : ui.setupSteps}
            </span>
          </div>
          {copilot.permissions.visualGuideEnabled !== false && (
            <button
              type="button"
              onClick={() => {
                copilot.startGuide('add_site', 'overview');
                onAfterNavigate?.();
              }}
              className="text-teal-600 dark:text-teal-400 hover:underline font-semibold shrink-0"
            >
              {DATA_VIEWS_NEEDING_SITE.has(copilot.activeView) ? extraCopy.emptySectionCta : ui.startBtn}
            </button>
          )}
        </div>
      )}

      {/* Collapsible Permissions Panel */}
      {showPerms && (
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 space-y-2.5 max-h-56 overflow-y-auto shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-500" />
              {ui.permsTitle}
            </span>
            <button
              type="button"
              onClick={() => setShowPerms(false)}
              className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              {ui.closeLabel}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {COPILOT_PERMISSION_LABELS.map((item) => (
              <label
                key={item.key}
                className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer py-1 px-2 rounded-lg hover:bg-slate-200/50 dark:hover:bg-slate-800"
              >
                <input
                  type="checkbox"
                  checked={Boolean(copilot.permissions[item.key])}
                  onChange={(e) => copilot.updatePermissions({ [item.key]: e.target.checked })}
                  className="accent-teal-600 w-3.5 h-3.5"
                />
                <span className="leading-tight">{item.labels[activeDisplayLang] || item.labels.en}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Collapsible Sessions History (backed by lightweight summaries) */}
      {showSessions && (
        <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 space-y-1.5 max-h-52 overflow-y-auto shrink-0">
          {historyItems.length > 0 && (
            <div className="relative">
              <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={sessionSearch}
                onChange={(e) => setSessionSearch(e.target.value)}
                placeholder={ui.searchHistory}
                className="w-full h-7 pl-7 pr-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-slate-700 dark:text-slate-200 outline-none focus:border-teal-500"
              />
            </div>
          )}
          {historyItems.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">{ui.noSessions}</p>
          ) : (
            historyItems
              .filter((s) => {
                const q = sessionSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  s.title.toLowerCase().includes(q) ||
                  (s.lastMessagePreview || '').toLowerCase().includes(q)
                );
              })
              .map((s) => (
                <div
                  key={s.id}
                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                    s.id === copilot.activeSessionId
                      ? 'bg-teal-600/10 text-teal-700 dark:text-teal-300 font-medium'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      copilot.selectSession(s.id);
                      setShowSessions(false);
                    }}
                    className="flex-1 text-left truncate"
                  >
                    <span>{s.title}</span>
                    <span className="ml-1.5 text-[10px] font-mono text-slate-400">
                      ({s.messageCount})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => copilot.deleteSession(s.id)}
                    className="text-slate-400 hover:text-rose-500 p-0.5"
                    aria-label={extraCopy.deleteLabel}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))
          )}
        </div>
      )}

      {/* Messages Area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 gseo-scroll">
        {copilot.sessionLoading && copilot.messages.length === 0 && (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-teal-500" />
            <span>{ui.analyzing}</span>
          </div>
        )}

        {!copilot.sessionLoading && copilot.messages.length === 0 && (
          <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center px-4 space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-teal-600/10 border border-teal-500/20 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            </div>
            <div className="space-y-1 max-w-sm">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{ui.emptyTitle}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {ui.emptyDesc}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => handleSubmit(undefined, prompt, 'text')}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-teal-500 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {copilot.messages.map((msg: CopilotMessage) => {
          const isUser = msg.role === 'user';
          const isSpeaking = voice.speakingId === msg.id;
          const msgLang = normalizeCopilotLang(msg.detectedLang, activeDisplayLang);
          const msgUi = COPILOT_UI_COPY[msgLang] || ui;
          return (
            <div
              key={msg.id}
              className={`flex flex-col gap-1.5 ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div
                dir={msg.dir || (isRtlLang(msg.detectedLang) ? 'rtl' : 'ltr')}
                className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                  isUser
                    ? 'bg-teal-600 text-white rounded-br-sm'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100 rounded-bl-sm'
                }`}
              >
                <div>{isUser ? msg.text : renderFormattedText(msg.text)}</div>

                {!isUser && (
                  <div className="mt-2 flex items-center justify-between gap-3 pt-1.5 border-t border-slate-200/70 dark:border-slate-700/60">
                    <div className="flex items-center gap-2">
                      <VeracityTag veracity={msg.veracity} ui={msgUi} />
                      {msg.detectedLang && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700/70 text-[9px] font-mono font-semibold text-slate-600 dark:text-slate-300">
                          {LANG_SHORT_LABEL[msg.detectedLang] || msg.detectedLang.toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.text)}
                        title={copiedId === msg.id ? msgUi.copied : msgUi.copy}
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 hover:text-teal-600 dark:text-slate-400 dark:hover:text-teal-400"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                      {voice.ttsSupported && msg.spokenSummary && (
                        <button
                          type="button"
                          onClick={() =>
                            isSpeaking
                              ? voice.stopSpeaking()
                              : voice.speak(msg.id, msg.spokenSummary!, undefined, msgLang)
                          }
                          className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 hover:text-teal-600 dark:text-slate-400 dark:hover:text-teal-400"
                        >
                          {isSpeaking ? (
                            <>
                              <Square className="w-2.5 h-2.5 fill-current" />
                              <span>{msgUi.stop}</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3 h-3" />
                              <span>{msgUi.listen}</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {isUser && msg.inputKind === 'voice' && (
                  <p className="text-[10px] opacity-80 mt-1 flex items-center gap-1">
                    <Mic className="w-2.5 h-2.5" />
                    {ui.voiceNote}
                  </p>
                )}
              </div>

              {/* Evidence Chips */}
              {!isUser && msg.evidence && msg.evidence.length > 0 && (
                <div className="flex flex-wrap gap-1.5 max-w-[92%]">
                  {msg.evidence.map((ev, i) => (
                    <div
                      key={i}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 text-[10px] flex items-center gap-1.5"
                    >
                      <span className="text-slate-500">{ev.label}:</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {ev.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Confirmation-Gated Action Card */}
              {!isUser && msg.pendingAction && (
                <div className="max-w-[92%] w-full rounded-xl border border-teal-500/35 bg-teal-50/70 dark:bg-teal-950/25 p-3 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        {msg.pendingAction.title}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                        {msg.pendingAction.summary}
                      </p>
                    </div>
                    {msg.pendingAction.status === 'executed' && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    )}
                  </div>

                  {msg.pendingAction.status === 'pending' && (
                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        disabled={copilot.actionBusyId === msg.pendingAction.id}
                        onClick={() => copilot.confirmAction(msg.pendingAction!.id)}
                        className="flex-1 min-h-[36px] px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                      >
                        {copilot.actionBusyId === msg.pendingAction.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        <span>{msgUi.confirmBtn}</span>
                      </button>
                      <button
                        type="button"
                        disabled={copilot.actionBusyId === msg.pendingAction.id}
                        onClick={() => copilot.cancelAction(msg.pendingAction!.id)}
                        className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {msgUi.cancelBtn}
                      </button>
                    </div>
                  )}

                  {msg.pendingAction.status === 'cancelled' && (
                    <p className="text-[11px] text-slate-500 italic">{msgUi.cancelledLabel}</p>
                  )}

                  {msg.pendingAction.status === 'failed' && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400">
                      {msg.pendingAction.resultSummary || msg.pendingAction.errorMessage}
                    </p>
                  )}
                </div>
              )}

              {/* Direct Navigation & Visual Guide Links */}
              {!isUser && (msg.navigationHint || msg.guideHint) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {msg.navigationHint && (
                    <button
                      type="button"
                      onClick={() =>
                        handleNavigateLink(msg.navigationHint!.view, msg.navigationHint!.siteId)
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-teal-500/30 bg-teal-50/50 dark:bg-teal-950/20 text-teal-700 dark:text-teal-300 text-[11px] font-medium hover:bg-teal-100/70 dark:hover:bg-teal-950/40 transition-colors"
                    >
                      <span>{msg.navigationHint.label}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                  {msg.guideHint && copilot.permissions.visualGuideEnabled !== false && (
                    <button
                      type="button"
                      onClick={() => {
                        copilot.startGuide(msg.guideHint!.guideId, msg.guideHint!.targetView);
                        onAfterNavigate?.();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-950/25 text-indigo-700 dark:text-indigo-300 text-[11px] font-medium hover:bg-indigo-100/70 dark:hover:bg-indigo-950/40 transition-colors"
                    >
                      <Compass className="w-3 h-3" />
                      <span>{msg.guideHint.label}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Follow-up suggestions */}
              {!isUser && msg.suggestedFollowUps && msg.suggestedFollowUps.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5 max-w-[92%]">
                  {msg.suggestedFollowUps.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => handleSubmit(undefined, f, 'text')}
                      className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[10px] text-slate-600 dark:text-slate-300 hover:border-teal-500 transition-colors"
                    >
                      {f}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {copilot.sending && (
          <div className="flex items-center gap-2 text-xs text-slate-500 px-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-500" />
            <span>{ui.analyzing}</span>
          </div>
        )}
      </div>

      {/* Errors */}
      {(copilot.error || voice.voiceError) && (
        <div className="px-4 py-1.5 bg-rose-50 dark:bg-rose-950/30 border-t border-rose-200 dark:border-rose-900 flex items-center justify-between gap-2 text-[11px] text-rose-700 dark:text-rose-300 shrink-0">
          <span className="truncate">{copilot.error || voice.voiceError}</span>
          <button
            type="button"
            onClick={() => {
              copilot.clearError();
              voice.clearVoiceError();
            }}
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Slash Command Palette */}
      {slashMatches.length > 0 && (
        <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 space-y-1 max-h-44 overflow-y-auto shrink-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1">
            {ui.slashTitle}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
            {slashMatches.map((item) => (
              <button
                key={item.cmd}
                type="button"
                onClick={() => {
                  const q = item.query[activeDisplayLang] || item.query.fr;
                  setInput('');
                  void handleSubmit(undefined, q, 'text');
                }}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-teal-500 text-left text-[11px] transition-colors"
              >
                <span className="font-mono font-semibold text-teal-600 dark:text-teal-400">
                  {item.cmd}
                </span>
                <span className="text-slate-600 dark:text-slate-300 truncate">
                  {item.label[activeDisplayLang] || item.label.fr}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Language Lock Popover */}
      {showLangMenu && (
        <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              copilot.setLockedLang('auto');
              setShowLangMenu(false);
            }}
            className={`px-2 py-1 rounded-md text-[10px] font-semibold border transition-colors ${
              copilot.lockedLang === 'auto'
                ? 'border-teal-500 bg-teal-600 text-white'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {ui.autoLangLabel}
          </button>
          {SUPPORTED_COPILOT_LANGS.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => {
                copilot.setLockedLang(code);
                setShowLangMenu(false);
              }}
              className={`px-2 py-1 rounded-md text-[10px] font-mono font-semibold border transition-colors ${
                copilot.lockedLang === code
                  ? 'border-teal-500 bg-teal-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {LANG_SHORT_LABEL[code]}
            </button>
          ))}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => handleSubmit(e)}
        className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] flex items-center gap-2 shrink-0"
      >
        {voice.sttSupported && (
          <button
            type="button"
            onClick={handleMicToggle}
            title={voice.listening ? ui.stop : ui.voiceNote}
            className={`w-10 h-10 rounded-xl border inline-flex items-center justify-center shrink-0 transition-colors ${
              voice.listening
                ? 'border-rose-500 bg-rose-500 text-white animate-pulse'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-teal-500'
            }`}
          >
            {voice.listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowLangMenu((v) => !v)}
          title={copilot.lockedLang === 'auto' ? ui.autoLangLabel : `Locked: ${LANG_SHORT_LABEL[copilot.lockedLang]}`}
          className={`h-10 px-2 rounded-xl border inline-flex items-center gap-1 shrink-0 text-[10px] font-mono font-semibold transition-colors ${
            copilot.lockedLang !== 'auto'
              ? 'border-teal-500/60 bg-teal-50 dark:bg-teal-950/30 text-teal-700 dark:text-teal-300'
              : liveInputLang !== activeDisplayLang
                ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/30 text-teal-700 dark:text-teal-300 ring-1 ring-teal-500/30'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-teal-500'
          }`}
        >
          {copilot.lockedLang !== 'auto' ? (
            <Lock className="w-3 h-3" />
          ) : (
            <Globe className="w-3 h-3" />
          )}
          <span>{LANG_SHORT_LABEL[liveInputLang]}</span>
        </button>

        <input
          value={input}
          dir={isRtlLang(liveInputLang) ? 'rtl' : 'ltr'}
          onChange={(e) => setInput(e.target.value)}
          placeholder={voice.listening ? liveUi.listeningPlaceholder : liveUi.placeholder}
          className="flex-1 min-w-0 h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
        />

        <button
          type="submit"
          disabled={copilot.sending || !input.trim()}
          aria-label="Send"
          className="w-10 h-10 rounded-xl bg-teal-600 hover:bg-teal-700 text-white inline-flex items-center justify-center shrink-0 disabled:opacity-50 transition-colors"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
