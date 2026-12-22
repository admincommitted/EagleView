// Charts of the Admin Dashboard: this period against last year by month, and ranked bars (branch, vendor, department ...).
// One hue for magnitude; last year in neutral grey; thin bars with rounded ends; hover shows the exact figure.
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui';

const SERIES = '#257de0';
const PREVIOUS = '#a3a3a3';
const GRID = '#e5e7eb';
const TICK = { fill: '#64748b', fontSize: 11 };
const TOOLTIP_STYLE = { borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 12 };
const ROW_HEIGHT = 30;

export const rupees = (value) => `₹${Math.round(Number(value) || 0).toLocaleString('en-IN')}`;
const shortRupees = (value) => {
  const amount = Number(value) || 0;
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)}Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `₹${Math.round(amount / 1000)}k`;
  return `₹${amount}`;
};
const count = (value) => String(value);

function ChartCard({ title, note, children, height }) {
  return (
    <Card>
      <CardHeader className="tw:mx-3 tw:mb-1 tw:justify-between tw:border-b tw:border-border tw:px-0 tw:pb-1">
        <CardTitle>{title}</CardTitle>
        {note && <span className="tw:text-[11px] tw:text-muted-foreground">{note}</span>}
      </CardHeader>
      <CardContent style={{ height }}>{children}</CardContent>
    </Card>
  );
}

/** Approved PO spend per month, this period next to the same months last year. */
export function MonthCompareChart({ months }) {
  const empty = !months.some((month) => month.current || month.previous);
  return (
    <ChartCard title="Month-wise Spend (approved POs)" note="this period vs same months last year" height={300}>
      {empty ? <p className="tw:m-0 tw:pt-16 tw:text-center tw:text-muted-foreground">No approved POs in these dates</p> : (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={months} margin={{ top: 8, right: 8, left: 4, bottom: 0 }} barGap={2}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="month" tick={TICK} axisLine={false} tickLine={false} />
            <YAxis tickFormatter={shortRupees} tick={TICK} axisLine={false} tickLine={false} width={56} />
            <Tooltip formatter={(value, name) => [rupees(value), name]} cursor={{ fill: 'rgba(0,0,0,0.04)' }} contentStyle={TOOLTIP_STYLE} />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} formatter={(value) => <span style={{ color: '#334155' }}>{value}</span>} />
            <Bar dataKey="current" name="This period" fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={22} />
            <Bar dataKey="previous" name="Last year" fill={PREVIOUS} radius={[4, 4, 0, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

/** Ranked horizontal bars, largest first: rows [{ name, value }]; `money` false for counts. */
export function RankChart({ title, rows, note, money = true, emptyText = 'Nothing in these dates' }) {
  const shown = rows.slice(0, 10);
  const height = Math.max(120, shown.length * ROW_HEIGHT + 40);
  const format = money ? rupees : count;
  return (
    <ChartCard title={title} note={note || (rows.length > 10 ? `top 10 of ${rows.length}` : '')} height={height}>
      {!shown.length ? <p className="tw:m-0 tw:pt-8 tw:text-center tw:text-muted-foreground">{emptyText}</p> : (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={shown} layout="vertical" margin={{ top: 4, right: 64, left: 4, bottom: 4 }}>
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="name" tick={TICK} axisLine={false} tickLine={false} width={160}
              tickFormatter={(name) => (String(name).length > 24 ? `${String(name).slice(0, 23)}…` : name)} />
            <Tooltip formatter={(value) => [format(value), money ? 'Amount' : 'Count']} cursor={{ fill: 'rgba(0,0,0,0.04)' }} contentStyle={TOOLTIP_STYLE} />
            <Bar dataKey="value" fill={SERIES} radius={[0, 4, 4, 0]} maxBarSize={16}
              label={{ position: 'right', formatter: (value) => (money ? shortRupees(value) : value), fill: '#334155', fontSize: 11 }} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}
