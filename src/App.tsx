import React, { useState } from 'react';
import { Upload, Activity, TrendingUp, DollarSign, Lightbulb } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, CartesianGrid, PieChart, Pie, Cell, Legend } from 'recharts';
import { ActivityCalendar } from 'react-activity-calendar';
import { parseVentraFile, type TransitStats } from './utils/ventraParser';
import './index.css';

function App() {
  const [data, setData] = useState<TransitStats | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const stats = await parseVentraFile(file);
        setData(stats);
      } catch (err) {
        console.error("Error parsing file", err);
        alert("Failed to parse file. Please ensure it's a valid Ventra export (CSV or Excel).");
      }
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    const fileName = file?.name.toLowerCase();

    if (file && (fileName?.endsWith('.csv') || fileName?.endsWith('.xlsx') || fileName?.endsWith('.xls'))) {
      try {
        const stats = await parseVentraFile(file);
        setData(stats);
      } catch (err) {
        console.error("Error parsing file", err);
        alert("Failed to parse file.");
      }
    } else {
      alert("Please drop a valid .csv, .xlsx, or .xls file.");
    }
  };

  return (
    <div className="app-container">
      <header className="header animate-fade-in">
        <h1>Ventra Transit Dashboard</h1>
        <p>Visualize your Chicago CTA adventures and transit spending.</p>
        {data && (
          <div style={{ marginTop: '1rem', display: 'inline-block', padding: '0.5rem 1rem', backgroundColor: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Analyzing data from</span>
            <strong style={{ color: 'var(--accent-color)', marginLeft: '0.5rem', marginRight: '0.5rem' }}>{data.dateRange}</strong>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>({data.totalDays} days)</span>
          </div>
        )}
      </header>

      {!data ? (
        <div className="animate-fade-in" style={{ animationDelay: '0.1s' }}>
          <label
            className={`upload-zone ${isDragging ? 'drag-active' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <input
              type="file"
              accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel"
              onChange={handleFileUpload}
              style={{ display: 'none' }}
            />
            <Upload className="upload-icon" size={48} />
            <div className="upload-text">Upload Ventra History</div>
            <div className="upload-subtext">Drag and drop your transaction history (CSV or Excel) or click to browse</div>
          </label>
        </div>
      ) : (
        <div className="dashboard-grid animate-fade-in">
          <div className="panel" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: '1.5rem', borderLeft: '4px solid var(--accent-color)' }}>
            <div style={{ backgroundColor: 'rgba(88, 166, 255, 0.1)', padding: '1rem', borderRadius: '50%' }}>
              <Lightbulb className="text-accent" size={32} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.25rem', color: 'var(--text-primary)', marginBottom: '0.25rem' }}>Smart Insight</h3>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '1.05rem' }}>{data.recommendations.insightText}</p>
            </div>
          </div>

          <div className="panel stat-card">
            <div className="stat-title">Total Rides</div>
            <div className="stat-value">{data.totalRides}</div>
            <Activity className="text-accent" size={24} style={{ marginTop: 'auto', alignSelf: 'flex-end' }} />
          </div>
          <div className="panel stat-card">
            <div className="stat-title">Top Stop/Route</div>
            <div className="stat-value">{data.topRoutes[0]?.route || '---'}</div>
            <TrendingUp className="text-success" size={24} style={{ marginTop: 'auto', alignSelf: 'flex-end' }} />
          </div>
          <div className="panel stat-card">
            <div className="stat-title">Total Spent</div>
            <div className="stat-value">${data.totalSpent.toFixed(2)}</div>
            <DollarSign className="text-accent" size={24} style={{ marginTop: 'auto', alignSelf: 'flex-end' }} />
          </div>

          <div className="panel chart-container">
            <h2 className="chart-title">Transit Activity Over Time</h2>
            <ResponsiveContainer width="100%" height="80%">
              <AreaChart data={data.dailyActivity}>
                <defs>
                  <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--accent-color)" stopOpacity={0.8} />
                    <stop offset="95%" stopColor="var(--accent-color)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" stroke="var(--text-secondary)" tickMargin={10} minTickGap={30} />
                <YAxis stroke="var(--text-secondary)" allowDecimals={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: 'var(--bg-tertiary)', borderColor: 'var(--border-color)', borderRadius: '8px' }}
                  itemStyle={{ color: 'var(--accent-color)' }}
                />
                <Area type="monotone" dataKey="count" stroke="var(--accent-color)" fillOpacity={1} fill="url(#colorCount)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="panel chart-container">
            <h2 className="chart-title">Most Frequented Routes & Stops</h2>
            <ResponsiveContainer width="100%" height="80%">
              <BarChart data={data.topRoutes} layout="vertical" margin={{ top: 5, right: 30, left: 100, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border-color)" />
                <XAxis type="number" stroke="var(--text-secondary)" allowDecimals={false} />
                <YAxis dataKey="route" type="category" stroke="var(--text-secondary)" width={90} tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} />
                <Tooltip
                  cursor={{ fill: 'var(--bg-tertiary)' }}
                  contentStyle={{ backgroundColor: 'var(--bg-tertiary)', borderColor: 'var(--border-color)', borderRadius: '8px' }}
                />
                <Bar dataKey="count" fill="var(--success-color)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="panel chart-container">
            <h2 className="chart-title">Bus vs Train Usage</h2>
            <ResponsiveContainer width="100%" height="80%">
              <PieChart>
                <Pie
                  data={data.vehicleBreakdown}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  dataKey="value"
                  stroke="none"
                >
                  {data.vehicleBreakdown.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={index === 0 ? 'var(--accent-color)' : 'var(--success-color)'} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)' }}
                  itemStyle={{ color: 'var(--text-primary)' }}
                />
                <Legend verticalAlign="bottom" height={40} wrapperStyle={{ paddingTop: '20px', color: 'var(--text-secondary)' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="panel chart-container" style={{ height: 'auto', padding: '2rem' }}>
            <h2 className="chart-title">Transit Heatmap</h2>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <ActivityCalendar
                data={data.dailyActivity.map(d => ({ date: d.date, count: d.count, level: Math.min(d.count, 4) }))}
                theme={{
                  light: ['var(--bg-tertiary)', '#c4e3ff', '#8ac5ff', '#58a6ff', '#1f7dd6'],
                  dark: ['var(--bg-tertiary)', '#132c45', '#1a416b', '#2662a1', '#3486db']
                }}
                colorScheme="dark"
                labels={{
                  legend: {
                    less: 'Less',
                    more: 'More'
                  },
                  months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
                  totalCount: '{{count}} rides in {{year}}',
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
