// "Ask Orava": an input pinned to the bottom of Money health. Answers open in a panel above it.
// Answers come from Gemini through our server (POST /api/ai/chat), which adds the user's data for
// the open month. If the call fails, the question goes back in the input and `onError` shows a
// toast. With no Gemini key on the server or the AI limit reached, the input is grayed out and a
// warning sign says why (the limit also pops up LimitModal). Replies stream in as server-sent
// events, and the bubble types them out. A reply can end with a chart of the user's data.
// The panel never takes more than half the screen. Minimize hides it and keeps the conversation
// (a slim bar brings it back); close ends it, so the next question starts a new chat.

import {
  type ComponentRef,
  type Ref,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Text, TextInput } from './Type';

import { type ChatMessage, MAX_CHAT_MESSAGE_LENGTH, MAX_CHAT_MESSAGES } from '@orava/contracts';

import type { Chart } from '@orava/core';

import { type AiBlock, useAiBlocked } from '../lib/aiStatus';
import { isExpectedAiError, streamChat } from '../lib/api';
import { colors, radius, type } from '../theme';
import { ChartView } from './Chart';
import { Icon } from './Icon';

interface Msg {
  from: 'me' | 'orava';
  text: string;
  chart?: Chart | null;
}

/** Lets the screen ask a question, as if the user had typed it. */
export interface OravaChatHandle {
  ask: (question: string) => void;
}

/** Always offered, after the ones about the open month. */
const SUGGESTIONS = [
  'How much can I spend this week?',
  'What can I cut next month?',
  'How do I compare to similar incomes?',
  'What’s coming up?',
];

const BLOCKED_LABEL: Record<AiBlock, string> = {
  unavailable: 'No Gemini connection',
  limited: 'Limit is reached',
};

/** The warning sign on the grayed-out input; hover or tap shows why. */
function BlockedBadge({ label }: { label: string }) {
  const [showTip, setShowTip] = useState(false);
  return (
    <>
      <Pressable
        onHoverIn={() => setShowTip(true)}
        onHoverOut={() => setShowTip(false)}
        onPress={() => setShowTip((t) => !t)}
        role="button"
        accessibilityLabel={label}
        hitSlop={8}
        style={s.badge}
      >
        <Icon name="warning" size={14} color={colors.warn} strokeWidth={2.2} />
      </Pressable>
      {showTip ? (
        <View style={s.tip} pointerEvents="none">
          <Text style={s.tipText}>{label}</Text>
        </View>
      ) : null}
    </>
  );
}

/** The conversation as the server takes it: the newest messages, each cut to the allowed length. */
const toMessages = (msgs: Msg[]): ChatMessage[] => {
  const recent = msgs.filter((m) => m.text.trim()).slice(-MAX_CHAT_MESSAGES);
  // Cutting to the newest messages can leave one of Orava's replies first; a conversation sent to
  // Gemini starts with the user.
  const first = recent.findIndex((m) => m.from === 'me');
  return recent.slice(Math.max(0, first)).map((m) => ({
    role: m.from === 'me' ? 'user' : 'model',
    text: m.text.slice(0, MAX_CHAT_MESSAGE_LENGTH),
  }));
};

export function OravaChat({
  ref,
  month,
  questions = [],
  onError,
}: {
  ref?: Ref<OravaChatHandle>;
  month: string;
  /** What to ask about this month, from the overview. */
  questions?: string[];
  /** Shows a message to the user (the screen's toast). */
  onError: (message: string) => void;
}) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);
  // Why Orava can't be asked now (no Gemini key, limit reached); BlockedBadge says it by the input.
  const blocked = useAiBlocked();
  const list = useRef<ComponentRef<typeof ScrollView>>(null);

  // The reply being written is the last message. `shown` is how many of its characters are on
  // screen (null when no reply is in progress); `target` is what has arrived so far.
  const [shown, setShown] = useState<number | null>(null);
  const target = useRef({ text: '', done: true });
  const busy = shown !== null;
  const off = busy || !!blocked;
  const [minimized, setMinimized] = useState(false);
  // Bumped when a chat is closed, so a reply still streaming into it is dropped.
  const chatId = useRef(0);
  // Cancels the reply being streamed when the chat is closed or the screen is left.
  const streaming = useRef<AbortController | null>(null);
  // Dock (panel + input) stays within half the screen; ~66 px is the input row and padding.
  const { height } = useWindowDimensions();
  const panelMax = Math.max(120, height * 0.5 - 66);

  const close = () => {
    chatId.current += 1;
    streaming.current?.abort();
    target.current = { text: '', done: true };
    setShown(null);
    setMsgs([]);
    setMinimized(false);
  };

  // Leaving the screen cancels a reply still streaming.
  useEffect(() => () => streaming.current?.abort(), []);

  // Typewriter: move `shown` toward what has arrived, a little faster when far behind.
  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => {
      setShown((n) => {
        if (n === null) return null;
        const { text, done } = target.current;
        if (n >= text.length) return done ? null : n;
        return Math.min(text.length, n + Math.max(2, Math.ceil((text.length - n) / 12)));
      });
    }, 30);
    return () => clearInterval(id);
  }, [busy]);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy || blocked) return;
    const history: Msg[] = [...msgs, { from: 'me', text: q }];
    const id = chatId.current;
    const write = (reply: string, done = false, chart: Chart | null = null) => {
      if (id !== chatId.current) return; // the chat was closed meanwhile
      target.current = { text: reply, done };
      setMsgs([...history, { from: 'orava', text: reply, chart }]);
    };
    write('');
    setShown(0);
    setDraft('');
    setMinimized(false);
    const abort = new AbortController();
    streaming.current = abort;
    try {
      const reply = await streamChat({ month, messages: toMessages(history) }, write, abort.signal);
      write(reply.text, true, reply.chart);
    } catch (e) {
      if (abort.signal.aborted || id !== chatId.current) return;
      // No reply: drop the question and put it back in the input, so it can be sent again.
      target.current = { text: '', done: true };
      setShown(null);
      setMsgs(msgs);
      setDraft((d) => d || q);
      // No key or the limit: the grayed-out input (and LimitModal) already say why.
      if (isExpectedAiError(e)) return;
      console.warn(e);
      onError('Failed to access the AI model, try again later.');
    } finally {
      if (streaming.current === abort) streaming.current = null;
    }
  };

  useImperativeHandle(ref, () => ({ ask: (question) => void send(question) }));

  return (
    <View style={s.dock}>
      {msgs.length && minimized ? (
        <Pressable
          onPress={() => setMinimized(false)}
          role="button"
          accessibilityLabel="Show chat with Orava"
          style={({ pressed }) => [s.bar, pressed && { opacity: 0.75 }]}
        >
          <Text style={s.panelTitle}>Orava</Text>
          <Text style={s.barText} numberOfLines={1}>
            {busy ? 'is thinking…' : (msgs[msgs.length - 1].text.split('\n')[0] ?? '')}
          </Text>
          <Icon name="up" size={18} color={colors.ink2} strokeWidth={2.2} />
        </Pressable>
      ) : msgs.length ? (
        <View style={[s.panel, { maxHeight: panelMax }]}>
          <View style={s.panelHead}>
            <Text style={s.panelTitle}>Orava</Text>
            <View style={s.headButtons}>
              <Pressable
                onPress={() => setMinimized(true)}
                role="button"
                accessibilityLabel="Minimize chat"
                hitSlop={10}
                style={({ pressed }) => [s.headBtn, pressed && { opacity: 0.6 }]}
              >
                <Icon name="down" size={18} color={colors.ink2} strokeWidth={2.2} />
              </Pressable>
              <Pressable
                onPress={close}
                role="button"
                accessibilityLabel="Close chat and start a new one"
                hitSlop={10}
                style={({ pressed }) => [s.headBtn, pressed && { opacity: 0.6 }]}
              >
                <Icon name="close" size={18} color={colors.ink2} strokeWidth={2.2} />
              </Pressable>
            </View>
          </View>
          <ScrollView
            ref={list}
            style={s.list}
            contentContainerStyle={{ gap: 8 }}
            onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
          >
            {msgs.map((m, i) => {
              const writing = busy && i === msgs.length - 1;
              const t = writing ? m.text.slice(0, shown ?? undefined) : m.text;
              return writing && !t ? (
                <View key={i} style={[s.bubble, s.orava]} accessibilityLabel="Orava is thinking">
                  <Text style={[s.text, s.typing]}>Orava is thinking…</Text>
                </View>
              ) : (
                <View
                  key={i}
                  style={[s.bubble, m.from === 'me' ? s.me : s.orava, !!m.chart && s.wide]}
                >
                  <Text style={[s.text, m.from === 'me' && { color: '#fff' }]}>{t}</Text>
                  {m.chart && !writing ? (
                    <View style={s.chart}>
                      <ChartView chart={m.chart} />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>
        </View>
      ) : focused && !blocked ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.chips}
          keyboardShouldPersistTaps="always"
        >
          {[...new Set([...questions, ...SUGGESTIONS])].map((q) => (
            <Pressable
              key={q}
              onPress={() => send(q)}
              role="button"
              style={({ pressed }) => [s.chip, pressed && { opacity: 0.75 }]}
            >
              <Text style={s.chipText}>{q}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <View style={s.inputRow}>
        <View style={s.inputWrap}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={() => send(draft)}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 150)}
            editable={!blocked}
            placeholder="Ask Orava…"
            placeholderTextColor={colors.faint}
            returnKeyType="send"
            style={[s.input, blocked && s.dimmed]}
            accessibilityLabel="Ask Orava a question"
          />
          {blocked ? <BlockedBadge label={BLOCKED_LABEL[blocked]} /> : null}
        </View>
        <Pressable
          onPress={() => send(draft)}
          disabled={off}
          role="button"
          accessibilityLabel="Send"
          style={({ pressed }) => [s.send, (pressed || off) && { opacity: 0.6 }]}
        >
          <Icon name="chevron" color="#fff" size={20} strokeWidth={2.4} />
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  dock: {
    backgroundColor: colors.card,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  panel: { gap: 6 },
  panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headButtons: { flexDirection: 'row', gap: 14 },
  headBtn: { padding: 2 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.mint,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  barText: { flex: 1, fontSize: 13, color: colors.ink2 },
  panelTitle: { fontSize: 13, fontWeight: '700', color: colors.green },
  list: { flexGrow: 0, flexShrink: 1 },
  bubble: { maxWidth: '85%', borderRadius: 14, paddingVertical: 8, paddingHorizontal: 12 },
  orava: { alignSelf: 'flex-start', backgroundColor: colors.mint },
  me: { alignSelf: 'flex-end', backgroundColor: colors.green },
  wide: { maxWidth: '100%', alignSelf: 'stretch' },
  chart: { marginTop: 10, padding: 12, borderRadius: 10, backgroundColor: colors.card },
  text: { ...type.body, color: colors.ink },
  typing: { color: colors.ink2, fontStyle: 'italic' },
  chips: { gap: 8 },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.green,
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  chipText: { ...type.small, fontWeight: '600', color: colors.green },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  inputWrap: { flex: 1 },
  input: {
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.mint,
    paddingHorizontal: 16,
    fontSize: 16, // below 16 iOS zooms into the field
    color: colors.ink,
  },
  dimmed: { opacity: 0.5 },
  badge: {
    position: 'absolute',
    top: -5,
    right: -3,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.warnBg,
    borderWidth: 1,
    borderColor: colors.warn,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tip: {
    position: 'absolute',
    bottom: '100%',
    right: 0,
    marginBottom: 6,
    backgroundColor: colors.night,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  tipText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
