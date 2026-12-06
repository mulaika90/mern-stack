import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export default function AdminAnalyticsCharts({ byStatus = [], byCategory = [] }) {
  return (
    <div className="admin-chart-grid">
      <article className="admin-chart-card">
        <h2>Bookings by status</h2>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={byStatus} margin={{ top: 8, right: 8, bottom: 8, left: -18 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--dash-border)" />
            <XAxis dataKey="_id" tick={{ fill: "var(--dash-muted)", fontSize: 10 }} />
            <YAxis allowDecimals={false} tick={{ fill: "var(--dash-muted)", fontSize: 10 }} />
            <Tooltip />
            <Bar dataKey="count" fill="#C8A24A" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </article>
      <article className="admin-chart-card">
        <h2>Bookings by category</h2>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={byCategory} margin={{ top: 8, right: 8, bottom: 8, left: -18 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--dash-border)" />
            <XAxis dataKey="_id" tick={{ fill: "var(--dash-muted)", fontSize: 9 }} interval={0} angle={-15} textAnchor="end" height={55} />
            <YAxis allowDecimals={false} tick={{ fill: "var(--dash-muted)", fontSize: 10 }} />
            <Tooltip />
            <Bar dataKey="count" fill="#C8A24A" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
        <p className="simulated-note">Revenue is simulated Sahulat Wallet activity.</p>
      </article>
    </div>
  );
}
