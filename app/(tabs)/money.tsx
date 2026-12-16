import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { dayLabel, diffDays } from '../../lib/dates';
import { today } from '../../lib/db';
import {
  Account, ar, Category, Debt, ensureSetup, listAccounts, listCategories, listDebts, listSavings, listSubs, listTx, monthBounds,
  monthlyCost, monthSummary, perMonth, runAutopay, Saving, shiftMonth, shortAr, Sub, trend, Tx,
} from '../../lib/finance';
import { fonts, useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

type Sum = Awaited<ReturnType<typeof monthSummary>>;
type Tab = 'overview' | 'activity' | 'budgets' | 'plans' | 'reports';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const RED = '#B4432E', GREEN = '#4F7A63';

export default function Money() {
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [tab, setTab] = useState<Tab>('overview');
  const [ym, setYm] = useState(() => today().slice(0, 7));
  const [q, setQ] = useState('');
  const [accts, setAccts] = useState<Account[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [txs, setTxs] = useState<Tx[]>([]);
  const [sum, setSum] = useState<Sum | null>(null);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [savings, setSavings] = useState<Saving[]>([]);
  const [tr, setTr] = useState<{ m: string; income: number; expense: number }[]>([]);
  const [acctFilter, setAcctFilter] = useState('');

  const load = useCallback(async () => {
    await ensureSetup(db);
    await runAutopay(db);
    const [from, to] = monthBounds(ym);
    const [a, c, t, s, su, d, sv, trd] = await Promise.all([
      listAccounts(db), listCategories(db), listTx(db, { from, to, q, account: acctFilter }), monthSummary(db, ym), listSubs(db), listDebts(db), listSavings(db), trend(db, 6),
    ]);
    setAccts(a); setCats(c); setTxs(t); setSum(s); setSubs(su); setDebts(d); setSavings(sv); setTr(trd);
  }, [db, ym, q, acctFilter]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const cat = (id: string | null) => cats.find((c) => c.id === id);
  const acct = (id: string | null) => accts.find((a) => a.id === id);
  const worth = accts.reduce((a, x) => a + x.balance, 0);
  const owe = debts.filter((d) => !d.settled && d.direction === 'owe').reduce((a, d) => a + d.amount - d.paid, 0);
  const owed = debts.filter((d) => !d.settled && d.direction === 'owed').reduce((a, d) => a + d.amount - d.paid, 0);
  const [y, m] = ym.split('-').map(Number);
  const newTx = (kind: Tx['kind']) => router.push({ pathname: '/txn/[id]', params: { id: 'new', kind } });

  const txRow = (t: Tx, last: boolean) => {
    const c = cat(t.category_id), a = acct(t.account_id), to = acct(t.to_account_id);
    const sign = t.kind === 'income' ? '+' : t.kind === 'expense' ? '−' : '';
    return (
      <Pressable key={t.id} onPress={() => router.push({ pathname: '/txn/[id]', params: { id: t.id } })}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderBottomWidth: last ? 0 : 1, borderColor: p.line }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: t.kind === 'transfer' ? p.line : c?.color ?? p.line, alignItems: 'center', justifyContent: 'center' }}>
          <T v="semibold" color="#fff">{t.kind === 'transfer' ? '⇄' : (c?.name ?? '?')[0]}</T>
        </View>
        <View style={{ flex: 1 }}>
          <T v="medium" numberOfLines={1}>{t.payee || (t.kind === 'transfer' ? `${a?.name ?? '?'} → ${to?.name ?? '?'}` : c?.name ?? 'Uncategorised')}</T>
          <T v="label" soft numberOfLines={1}>{dayLabel(t.day)} · {t.kind === 'transfer' ? 'Transfer' : `${c?.name ?? '—'} · ${a?.name ?? '—'}`}{t.note ? ` · ${t.note}` : ''}</T>
        </View>
        <T v="semibold" color={t.kind === 'income' ? GREEN : t.kind === 'expense' ? p.ink : p.inkSoft}>{sign}{ar(t.amount)}</T>
      </Pressable>
    );
  };

  const monthNav = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Pressable onPress={() => setYm(shiftMonth(ym, -1))} hitSlop={14} accessibilityLabel="Previous month"><T v="h2">‹</T></Pressable>
      <T v="h2">{MONTHS[m - 1]} {y}</T>
      <Pressable onPress={() => setYm(shiftMonth(ym, 1))} hitSlop={14} accessibilityLabel="Next month"><T v="h2">›</T></Pressable>
    </View>
  );

  const budgetBars = (limit?: number) => {
    const exp = cats.filter((c) => c.kind === 'expense');
    const rows = exp.map((c) => ({ c, spent: sum?.byCat.get(c.id) ?? 0 })).filter((r) => r.c.budget || r.spent)
      .sort((a, b) => (b.c.budget ? b.spent / b.c.budget : 0) - (a.c.budget ? a.spent / a.c.budget : 0));
    const totalBudget = exp.reduce((a, c) => a + (c.budget ?? 0), 0);
    const [from, to] = monthBounds(ym);
    const isNow = today() >= from && today() <= to;
    const daysIn = Number(to.slice(8)), dayNow = isNow ? Number(today().slice(8)) : daysIn;
    return (
      <Glass style={{ padding: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <T v="semibold">Budgets</T>
          <Pressable onPress={() => router.push('/finance-setup')} hitSlop={10}><T v="label" color={p.accent}>Edit</T></Pressable>
        </View>
        {totalBudget > 0 && (
          <T v="label" soft>{ar(sum?.expense ?? 0)} of {ar(totalBudget)} · {isNow ? `${daysIn - dayNow} days left · ${ar(Math.max(0, (totalBudget - (sum?.expense ?? 0)) / Math.max(1, daysIn - dayNow + 1)))} a day` : 'month closed'}</T>
        )}
        {rows.length === 0 && <T soft>Set a monthly budget on your categories to track them here.</T>}
        {rows.slice(0, limit ?? rows.length).map(({ c, spent }) => {
          const pct = c.budget ? spent / c.budget : 0, over = c.budget && spent > c.budget;
          const pace = c.budget && isNow ? dayNow / daysIn : null;
          return (
            <View key={c.id} style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T v="medium">{c.name}</T>
                <T v="label" color={over ? RED : p.inkSoft}>{c.budget ? `${shortAr(spent)} / ${shortAr(c.budget)}` : shortAr(spent)}</T>
              </View>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: p.line, overflow: 'hidden' }}>
                <View style={{ width: `${Math.min(1, c.budget ? pct : 1) * 100}%`, height: 8, borderRadius: 4, backgroundColor: over ? RED : c.color ?? p.accent, opacity: c.budget ? 1 : 0.35 }} />
                {pace !== null && <View style={{ position: 'absolute', left: `${pace * 100}%`, top: 0, bottom: 0, width: 2, backgroundColor: p.ink, opacity: 0.4 }} />}
              </View>
              {over ? <T v="label" color={RED}>Over by {ar(spent - c.budget!)}</T> : null}
            </View>
          );
        })}
      </Glass>
    );
  };

  const upcoming = subs.filter((s) => s.active && diffDays(s.next_day, today()) <= 14);
  const overview = (
    <>
      <Glass style={{ padding: 18, gap: 4 }}>
        <T v="label" soft>NET WORTH</T>
        <T v="hero" style={{ fontSize: 34 }}>{ar(worth + owed - owe)}</T>
        <T v="label" soft>{ar(worth)} in accounts{owed ? ` · ${shortAr(owed)} owed to you` : ''}{owe ? ` · ${shortAr(owe)} you owe` : ''}</T>
      </Glass>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[['In', sum?.income ?? 0, GREEN], ['Out', sum?.expense ?? 0, p.ink], ['Left', sum?.net ?? 0, (sum?.net ?? 0) < 0 ? RED : p.accent]].map(([k, v, c]) => (
          <Glass key={k as string} style={{ flex: 1, padding: 14, gap: 2 }}><T v="label" soft>{k as string}</T><T v="semibold" color={c as string}>{shortAr(v as number)}</T></Glass>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Glass onPress={() => newTx('expense')} style={{ flex: 1, padding: 14, alignItems: 'center', backgroundColor: p.accent, borderColor: p.accent }}><T v="semibold" color={p.onAccent}>− Expense</T></Glass>
        <Glass onPress={() => newTx('income')} style={{ flex: 1, padding: 14, alignItems: 'center' }}><T v="semibold">+ Income</T></Glass>
        <Glass onPress={() => newTx('transfer')} style={{ flex: 1, padding: 14, alignItems: 'center' }}><T v="semibold">⇄ Move</T></Glass>
      </View>
      <Glass style={{ padding: 16, gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T v="semibold">Accounts</T>
          <Pressable onPress={() => router.push('/finance-setup')} hitSlop={10}><T v="label" color={p.accent}>Manage</T></Pressable>
        </View>
        {accts.map((a) => (
          <Pressable key={a.id} onPress={() => { setAcctFilter(a.id); setTab('activity'); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: a.color ?? p.accent }} />
            <T style={{ flex: 1 }}>{a.name} <T v="label" soft>{a.kind}</T></T>
            <T v="semibold" color={a.balance < 0 ? RED : p.ink}>{ar(a.balance)}</T>
          </Pressable>
        ))}
      </Glass>
      {budgetBars(4)}
      {upcoming.length > 0 && (
        <Glass style={{ padding: 16, gap: 8 }}>
          <T v="semibold">Renewing soon</T>
          {upcoming.map((s) => (
            <Pressable key={s.id} onPress={() => router.push({ pathname: '/sub/[id]', params: { id: s.id } })} style={{ flexDirection: 'row', justifyContent: 'space-between', minHeight: 36, alignItems: 'center' }}>
              <T>{s.name} <T v="label" soft>{dayLabel(s.next_day)}</T></T><T v="semibold">{ar(s.amount)}</T>
            </Pressable>
          ))}
        </Glass>
      )}
      <Glass style={{ padding: 16 }}>
        <T v="semibold" style={{ marginBottom: 4 }}>Recent</T>
        {txs.length === 0 && <T soft>No transactions this month.</T>}
        {txs.slice(0, 6).map((t, i, a) => txRow(t, i === a.length - 1))}
      </Glass>
    </>
  );

  const byDay = new Map<string, Tx[]>();
  for (const t of txs) byDay.set(t.day, [...(byDay.get(t.day) ?? []), t]);
  const activity = (
    <>
      <Glass style={{ paddingHorizontal: 14 }} radius={18}>
        <TextInput value={q} onChangeText={setQ} placeholder="Search payee or note" placeholderTextColor={p.inkSoft} accessibilityLabel="Search transactions" style={{ height: 44, fontFamily: fonts.regular, color: p.ink }} />
      </Glass>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip label="All accounts" on={!acctFilter} onPress={() => setAcctFilter('')} />
        {accts.map((a) => <Chip key={a.id} label={a.name} on={acctFilter === a.id} onPress={() => setAcctFilter(a.id)} />)}
      </View>
      {[...byDay.entries()].map(([d, list]) => {
        const net = list.reduce((a, t) => a + (t.kind === 'income' ? t.amount : t.kind === 'expense' ? -t.amount : 0), 0);
        return (
          <Glass key={d} style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="label" soft>{dayLabel(d).toUpperCase()}</T><T v="label" soft>{net > 0 ? '+' : ''}{ar(net)}</T></View>
            {list.map((t, i) => txRow(t, i === list.length - 1))}
          </Glass>
        );
      })}
      {txs.length === 0 && <T soft>Nothing here for this month.</T>}
    </>
  );

  const plans = (
    <>
      <Glass style={{ padding: 16, gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <T v="semibold">Subscriptions</T><T v="label" soft>{ar(monthlyCost(subs))} / month</T>
        </View>
        {subs.map((s) => (
          <Pressable key={s.id} onPress={() => router.push({ pathname: '/sub/[id]', params: { id: s.id } })} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 10, opacity: s.active ? 1 : 0.45 }}>
            <View style={{ flex: 1 }}><T v="medium">{s.name}</T><T v="label" soft>{s.active ? `Next ${dayLabel(s.next_day)}${s.autopay ? ' · autopay' : ''}` : 'Paused'}</T></View>
            <T v="semibold">{ar(s.amount)}</T>
          </Pressable>
        ))}
        <Pressable onPress={() => router.push({ pathname: '/sub/[id]', params: { id: 'new' } })} style={{ minHeight: 40, justifyContent: 'center' }}><T color={p.accent} v="semibold">+ Add subscription</T></Pressable>
      </Glass>
      <Glass style={{ padding: 16, gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <T v="semibold">Debts & loans</T><T v="label" soft>owe {shortAr(owe)} · owed {shortAr(owed)}</T>
        </View>
        {debts.map((d) => {
          const left = d.amount - d.paid, late = !d.settled && d.due_day && d.due_day < today();
          return (
            <Pressable key={d.id} onPress={() => router.push({ pathname: '/debt/[id]', params: { id: d.id } })} style={{ gap: 6, paddingVertical: 8, opacity: d.settled ? 0.45 : 1 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T v="medium">{d.direction === 'owe' ? `You owe ${d.person}` : `${d.person} owes you`}</T>
                <T v="semibold" color={d.direction === 'owe' ? RED : GREEN}>{d.settled ? 'Settled' : ar(left)}</T>
              </View>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: p.line }}><View style={{ width: `${Math.min(1, d.paid / d.amount) * 100}%`, height: 6, borderRadius: 3, backgroundColor: d.direction === 'owe' ? RED : GREEN }} /></View>
              {d.due_day && !d.settled ? <T v="label" color={late ? RED : p.inkSoft}>{late ? 'Late since' : 'Due'} {dayLabel(d.due_day)}</T> : null}
            </Pressable>
          );
        })}
        <Pressable onPress={() => router.push({ pathname: '/debt/[id]', params: { id: 'new' } })} style={{ minHeight: 40, justifyContent: 'center' }}><T color={p.accent} v="semibold">+ Add debt or loan</T></Pressable>
      </Glass>
      <Glass style={{ padding: 16, gap: 8 }}>
        <T v="semibold">Savings goals</T>
        {savings.map((s) => {
          const pm = perMonth(s);
          return (
            <Pressable key={s.id} onPress={() => router.push({ pathname: '/saving/[id]', params: { id: s.id } })} style={{ gap: 6, paddingVertical: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="medium">{s.name}</T><T v="label" soft>{shortAr(s.saved)} / {shortAr(s.target)}</T></View>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: p.line }}><View style={{ width: `${Math.min(1, s.saved / s.target) * 100}%`, height: 8, borderRadius: 4, backgroundColor: s.color ?? p.accent }} /></View>
              {pm ? <T v="label" soft>Put aside {ar(pm)} a month to reach it by {dayLabel(s.deadline!)}</T> : null}
            </Pressable>
          );
        })}
        <Pressable onPress={() => router.push({ pathname: '/saving/[id]', params: { id: 'new' } })} style={{ minHeight: 40, justifyContent: 'center' }}><T color={p.accent} v="semibold">+ Add savings goal</T></Pressable>
      </Glass>
    </>
  );

  const reports = () => {
    const exp = cats.filter((c) => c.kind === 'expense').map((c) => ({ c, v: sum?.byCat.get(c.id) ?? 0 })).filter((r) => r.v > 0).sort((a, b) => b.v - a.v);
    const inc = cats.filter((c) => c.kind === 'income').map((c) => ({ c, v: sum?.inCat.get(c.id) ?? 0 })).filter((r) => r.v > 0).sort((a, b) => b.v - a.v);
    const total = exp.reduce((a, r) => a + r.v, 0) || 1;
    const max = Math.max(1, ...tr.flatMap((t) => [t.income, t.expense]));
    const rate = sum && sum.income ? Math.round((sum.net / sum.income) * 100) : null;
    return (
      <>
        <Glass style={{ padding: 16, gap: 12 }}>
          <T v="semibold">Where the money went</T>
          <View style={{ flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', backgroundColor: p.line }}>
            {exp.map((r) => <View key={r.c.id} style={{ flex: r.v, backgroundColor: r.c.color ?? p.accent }} />)}
          </View>
          {exp.length === 0 && <T soft>No spending this month.</T>}
          {exp.map((r) => (
            <View key={r.c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: r.c.color ?? p.accent }} />
              <T style={{ flex: 1 }}>{r.c.name}</T>
              <T v="label" soft>{Math.round((r.v / total) * 100)}%</T>
              <T v="semibold" style={{ width: 96, textAlign: 'right' }}>{shortAr(r.v)}</T>
            </View>
          ))}
        </Glass>
        <Glass style={{ padding: 16, gap: 10 }}>
          <T v="semibold">Last 6 months</T>
          <View style={{ height: 120, flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
            {tr.map((t) => (
              <View key={t.m} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 100 }}>
                  <View style={{ width: 9, height: `${(t.income / max) * 100}%`, minHeight: 2, borderRadius: 3, backgroundColor: GREEN }} />
                  <View style={{ width: 9, height: `${(t.expense / max) * 100}%`, minHeight: 2, borderRadius: 3, backgroundColor: p.accent }} />
                </View>
                <T v="label" soft>{MONTHS[Number(t.m.slice(5)) - 1].slice(0, 3)}</T>
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 14 }}>
            <T v="label" soft><T color={GREEN}>■</T> Income</T><T v="label" soft><T color={p.accent}>■</T> Spending</T>
          </View>
        </Glass>
        <Glass style={{ padding: 16, gap: 8 }}>
          <T v="semibold">Income sources</T>
          {inc.length === 0 && <T soft>No income recorded this month.</T>}
          {inc.map((r) => <View key={r.c.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>{r.c.name}</T><T v="semibold" color={GREEN}>{ar(r.v)}</T></View>)}
          {rate !== null && <T v="label" soft>Savings rate this month: {rate}% of income.</T>}
        </Glass>
      </>
    );
  };

  return (
    <Screen>
      <T v="hero">Money</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(['overview', 'activity', 'budgets', 'plans', 'reports'] as const).map((t) => <Chip key={t} label={t[0].toUpperCase() + t.slice(1)} on={tab === t} onPress={() => setTab(t)} />)}
      </View>
      {tab !== 'plans' && monthNav}
      {tab === 'overview' && overview}
      {tab === 'activity' && activity}
      {tab === 'budgets' && budgetBars()}
      {tab === 'plans' && plans}
      {tab === 'reports' && reports()}
    </Screen>
  );
}
