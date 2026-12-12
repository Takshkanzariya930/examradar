interface HeatData {
  papers: string[];
  rows: { unitId: string; name: string; cells: number[] }[];
}

export default function Heatmap({ data }: { data: HeatData }) {
  const max = Math.max(1, ...data.rows.flatMap((r) => r.cells));
  return (
    <div className="rounded-xl border border-line bg-card p-3 overflow-x-auto">
      <table className="text-xs border-separate border-spacing-[3px]">
        <thead>
          <tr>
            <th />
            {data.papers.map((p) => (
              <th key={p} className="font-mono font-normal text-muted px-0.5 [writing-mode:vertical-rl] rotate-180 h-12 text-left">
                {p}
              </th>
            ))}
            <th className="text-muted font-normal pl-2 text-right">avg</th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((r) => {
            const avg = r.cells.reduce((a, b) => a + b, 0) / (r.cells.length || 1);
            return (
              <tr key={r.unitId}>
                <th className="text-left font-medium pr-2 whitespace-nowrap" title={r.name}>
                  {r.unitId} <span className="font-normal text-muted hidden sm:inline">{r.name.length > 18 ? r.name.slice(0, 17) + "…" : r.name}</span>
                </th>
                {r.cells.map((v, i) => (
                  <td
                    key={i}
                    title={`${r.name}, ${data.papers[i]}: ${v} marks`}
                    className="w-6 h-6 rounded text-center tabular-nums"
                    style={{
                      background: v ? `rgba(59, 63, 182, ${0.12 + 0.88 * (v / max)})` : "#f3f0ea",
                      color: v / max > 0.5 ? "white" : "#1b1a17",
                    }}
                  >
                    {v ? Math.round(v) : ""}
                  </td>
                ))}
                <td className="pl-2 text-right tabular-nums text-muted">{avg.toFixed(0)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
