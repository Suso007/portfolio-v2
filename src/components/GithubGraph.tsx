import { useEffect, useMemo, useState } from 'react';
import { ActivityCalendar, type Activity } from 'react-activity-calendar';
import './styles/GithubGraph.css'; // Make sure this path is correct

// Contributions from every account listed here are summed into one graph.
const USERNAMES = ['Suso007', 'inloom-nextorg'];

const API = 'https://github-contributions-api.jogruber.de/v4';

type ApiResponse = { contributions: { date: string; count: number }[] };

// Same data source react-github-calendar uses, but fetched once per account
// so the daily counts can be added together.
async function fetchCombined(signal: AbortSignal): Promise<Activity[]> {
    const responses = await Promise.all(
        USERNAMES.map(async (user) => {
            const res = await fetch(`${API}/${user}?y=last`, { signal });
            if (!res.ok) throw new Error(`Failed to load contributions for ${user}`);
            return (await res.json()) as ApiResponse;
        }),
    );

    const byDate = new Map<string, number>();
    for (const { contributions } of responses) {
        for (const { date, count } of contributions) {
            byDate.set(date, (byDate.get(date) ?? 0) + count);
        }
    }

    // Levels have to be recomputed: each account's own levels are relative to
    // that account's activity, which means nothing once the counts are summed.
    // Quartiles of the non-zero days, like GitHub does.
    const nonZero = [...byDate.values()].filter((c) => c > 0).sort((a, b) => a - b);
    const q = (p: number) => nonZero[Math.min(nonZero.length - 1, Math.floor(nonZero.length * p))];
    const [t1, t2, t3] = [q(0.25), q(0.5), q(0.75)];

    return [...byDate.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, count]) => ({
            date,
            count,
            level: count === 0 ? 0 : count <= t1 ? 1 : count <= t2 ? 2 : count <= t3 ? 3 : 4,
        }));
}

const GithubGraph = () => {
    const explicitTheme = {
        light: ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'],
        dark: ['#161b22', '#0e4429', '#006d32', '#26a641', '#39d353'],
    };

    const [data, setData] = useState<Activity[] | null>(null);
    const [error, setError] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        fetchCombined(controller.signal)
            .then(setData)
            .catch((e) => {
                if (e.name !== 'AbortError') setError(true);
            });
        return () => controller.abort();
    }, []);

    // The calendar needs placeholder data while loading to render its skeleton.
    const placeholder = useMemo<Activity[]>(() => {
        const days: Activity[] = [];
        const d = new Date();
        d.setDate(d.getDate() - 364);
        for (let i = 0; i < 365; i++) {
            days.push({ date: d.toISOString().slice(0, 10), count: 0, level: 0 });
            d.setDate(d.getDate() + 1);
        }
        return days;
    }, []);

    return (
        <section className="github-section" aria-label="GitHub contribution activity">
            <h2>Commits Over Time</h2>

            <div className="github-profile">
                <p className="github-profile-name">
                    Combined activity of{' '}
                    {USERNAMES.map((u, i) => (
                        <span key={u}>
                            {i > 0 && ' + '}
                            <a href={`https://github.com/${u}`} target="_blank" rel="noreferrer">
                                @{u}
                            </a>
                        </span>
                    ))}
                </p>

                {error ? (
                    <p className="github-profile-name">Couldn't load contribution data.</p>
                ) : (
                    <ActivityCalendar
                        data={data ?? placeholder}
                        loading={!data}
                        colorScheme="dark"
                        theme={explicitTheme}
                        blockSize={16}
                        blockMargin={6}
                        fontSize={16}
                        labels={{ totalCount: '{{count}} contributions in the last year' }}
                    />
                )}
            </div>
        </section>
    );
};

export default GithubGraph;
