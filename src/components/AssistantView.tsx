import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, Check, Copy, ExternalLink, Send, Trash2 } from 'lucide-react';
import type {
  AdvisorResponseStyle,
  AirQualitySnapshot,
  ChatTurn,
  FamilyProfile,
} from '../shared/types';
import { isSafeHttpUrl } from '../shared/impactCalculator';

interface AssistantViewProps {
  profile: FamilyProfile;
  airQuality: AirQualitySnapshot | null;
  messages: ChatTurn[];
  sending: boolean;
  error: string | null;
  responseStyle: AdvisorResponseStyle;
  onChangeResponseStyle: (style: AdvisorResponseStyle) => void;
  onSend: (text: string) => void;
  onClear: () => void;
}

const RESPONSE_STYLE_OPTIONS: Array<{ id: AdvisorResponseStyle; label: string }> = [
  { id: 'family_simple', label: 'Simple Family Guide' },
  { id: 'detailed', label: 'Detailed Science' },
  { id: 'community_notice', label: 'Community Notice' },
];

function renderSafeMessageLines(text: string) {
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim().length > 0);

  return blocks.map((block, blockIdx) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const isBulletList = lines.every((l) => /^(-|\*|\d+\.)\s+/.test(l));

    if (isBulletList) {
      return (
        <ul key={blockIdx} className="my-2 space-y-1.5 pl-4 list-disc text-sm leading-relaxed">
          {lines.map((line, lineIdx) => (
            <li key={lineIdx}>{line.replace(/^(-|\*|\d+\.)\s+/, '').replace(/\*\*/g, '')}</li>
          ))}
        </ul>
      );
    }

    return (
      <p key={blockIdx} className="my-2 text-sm leading-relaxed first:mt-0 last:mb-0">
        {lines.join(' ').replace(/\*\*/g, '')}
      </p>
    );
  });
}

export function AssistantView({
  profile,
  airQuality,
  messages,
  sending,
  error,
  responseStyle,
  onChangeResponseStyle,
  onSend,
  onClear,
}: AssistantViewProps) {
  const [input, setInput] = useState('');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, sending]);

  const handleCopy = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx(null), 2000);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  const quickPrompts = [
    `What is the safest schedule for school runs and outdoor errands in ${profile.city} today?`,
    `Give me a step-by-step zero-cost or DIY indoor air setup for a ${profile.homeType.replace(/_/g, ' ')} using ${profile.heatingFuel.replace(/_/g, ' ')}.`,
    `Draft a polite WhatsApp message for our ${profile.city} neighborhood group encouraging zero idling and no winter leaf burning, with clear health impact facts.`,
    `How does switching from ${profile.commuteMode.replace(/_/g, ' ')} on peak smog days change both our family’s PM2.5 exposure and neighborhood emissions?`,
  ];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;
    setInput('');
    onSend(trimmed);
  };

  return (
    <section
      aria-labelledby="assistant-heading"
      className="flex min-h-[620px] flex-col rounded-lg border border-slate-200 bg-white"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
        <div>
          <h2 id="assistant-heading" className="text-lg font-semibold text-slate-900">
            Smog &amp; Clean-Air Advisor
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Context-aware for {profile.city}
            {airQuality ? ` · Live US AQI ${airQuality.usAqi} · PM2.5 ${airQuality.pm25} µg/m³` : ''} · Web-grounded answers
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Advisor reading style and format"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            {RESPONSE_STYLE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={responseStyle === opt.id}
                onClick={() => onChangeResponseStyle(opt.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  responseStyle === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear thread
            </button>
          )}
        </div>
      </div>

      {/* Transcript */}
      <div
        aria-live="polite"
        className="flex-1 space-y-5 overflow-y-auto px-6 py-6"
      >
        {messages.length === 0 ? (
          <div className="mx-auto max-w-2xl py-6">
            <h3 className="text-base font-semibold text-slate-900">
              Ask about daily winter routines, indoor air fixes, or community outreach
            </h3>
            <p className="mt-1.5 text-sm text-slate-600">
              Every reply incorporates your household profile, live air quality telemetry, and web-grounded local winter smog context.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSend(prompt)}
                  disabled={sending}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-left text-sm leading-snug text-slate-800 transition-colors hover:border-teal-700 hover:bg-teal-50/40 disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((turn, idx) => (
            <div
              key={idx}
              className={`flex flex-col ${
                turn.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div className="mb-1 flex items-center gap-3 text-xs font-medium text-slate-500">
                <span>{turn.role === 'user' ? 'You' : 'ClearWinter Advisor'}</span>
                {turn.role === 'model' && (
                  <button
                    type="button"
                    onClick={() => void handleCopy(turn.text, idx)}
                    className="inline-flex items-center gap-1 text-slate-500 transition-colors hover:text-teal-700"
                    aria-label="Copy advisor reply to clipboard"
                  >
                    {copiedIdx === idx ? (
                      <>
                        <Check className="h-3 w-3 text-teal-700" aria-hidden="true" />
                        <span className="text-teal-700">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                )}
              </div>
              <div
                className={`max-w-3xl rounded-lg px-4 py-3.5 ${
                  turn.role === 'user'
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                {renderSafeMessageLines(turn.text)}

                {turn.sources && turn.sources.length > 0 && (
                  <div className="mt-3 border-t border-slate-200/80 pt-2.5">
                    <p className="text-[11px] font-medium text-slate-500">Sources</p>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                      {turn.sources
                        .filter((src) => isSafeHttpUrl(src.url))
                        .map((src) => (
                          <a
                            key={src.url}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
                          >
                            <span className="max-w-[200px] truncate">{src.title}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                          </a>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {sending && (
          <div className="flex flex-col items-start">
            <span className="mb-1 text-xs font-medium text-slate-500">ClearWinter Advisor</span>
            <div className="w-64 animate-pulse rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="h-3 w-48 rounded bg-slate-200" />
              <div className="mt-2 h-3 w-36 rounded bg-slate-200" />
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50/50 p-4 text-sm text-red-700"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-slate-200 bg-white px-6 py-4"
      >
        <label htmlFor="assistant-input" className="sr-only">
          Ask ClearWinter Advisor a question
        </label>
        <div className="flex items-center gap-3">
          <input
            id="assistant-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask about winter smog in ${profile.city}, DIY filters, or neighborhood outreach...`}
            maxLength={1200}
            disabled={sending}
            className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none disabled:bg-slate-50"
          />
          <button
            type="submit"
            disabled={sending || input.trim().length < 2}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            Send
          </button>
        </div>
      </form>
    </section>
  );
}
