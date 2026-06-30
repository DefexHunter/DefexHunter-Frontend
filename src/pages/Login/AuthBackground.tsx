import { useEffect, useRef } from 'react';

/* ── Particle canvas + network graph background ─────────────── */
export function AuthBackground() {
    const ref = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = ref.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const drawingCanvas = canvas;
        const drawingContext = ctx;

        let animId = 0;
        let t = 0;

        const nodes = [
            { rx: 0.12, ry: 0.18 },
            { rx: 0.28, ry: 0.10 },
            { rx: 0.48, ry: 0.07 },
            { rx: 0.64, ry: 0.16 },
            { rx: 0.82, ry: 0.09 },
            { rx: 0.18, ry: 0.42 },
            { rx: 0.44, ry: 0.33 },
            { rx: 0.70, ry: 0.40 },
            { rx: 0.09, ry: 0.68 },
            { rx: 0.34, ry: 0.70 },
            { rx: 0.59, ry: 0.63 },
            { rx: 0.88, ry: 0.58 },
        ] as const;

        const edges = [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 4],
            [1, 5],
            [2, 6],
            [3, 7],
            [5, 6],
            [6, 7],
            [5, 8],
            [6, 9],
            [7, 10],
            [9, 10],
            [10, 11],
            [4, 11],
        ] as const;

        interface Particle {
            x: number;
            y: number;
            vx: number;
            vy: number;
            r: number;
            life: number;
            speed: number;
            col: [number, number, number];
        }

        const particles: Particle[] = Array.from({ length: 70 }, () => {
            const c = Math.random();

            return {
                x: Math.random() * drawingCanvas.width,
                y: Math.random() * drawingCanvas.height,
                vx: (Math.random() - 0.5) * 0.22,
                vy: (Math.random() - 0.5) * 0.22,
                r: Math.random() * 1.4 + 0.4,
                life: Math.random() * Math.PI * 2,
                speed: 0.003 + Math.random() * 0.002,
                col:
                    c < 0.4
                        ? [99, 102, 241]
                        : c < 0.7
                          ? [6, 182, 212]
                          : [139, 92, 246],
            };
        });

        function resize() {
            drawingCanvas.width = drawingCanvas.offsetWidth;
            drawingCanvas.height = drawingCanvas.offsetHeight;

            particles.forEach((p) => {
                p.x = Math.random() * drawingCanvas.width;
                p.y = Math.random() * drawingCanvas.height;
            });
        }

        resize();

        const ro = new ResizeObserver(resize);
        ro.observe(canvas);

        function draw() {
            const W = drawingCanvas.width;
            const H = drawingCanvas.height;

            drawingContext.clearRect(0, 0, W, H);

            // Grid
            drawingContext.strokeStyle = 'rgba(99,102,241,0.035)';
            drawingContext.lineWidth = 0.5;

            for (let x = 0; x < W; x += 48) {
                drawingContext.beginPath();
                drawingContext.moveTo(x, 0);
                drawingContext.lineTo(x, H);
                drawingContext.stroke();
            }

            for (let y = 0; y < H; y += 48) {
                drawingContext.beginPath();
                drawingContext.moveTo(0, y);
                drawingContext.lineTo(W, y);
                drawingContext.stroke();
            }

            // Particles
            particles.forEach((p) => {
                p.life += p.speed;
                p.x += p.vx;
                p.y += p.vy;

                if (p.x < 0) p.x = W;
                if (p.x > W) p.x = 0;
                if (p.y < 0) p.y = H;
                if (p.y > H) p.y = 0;

                const a = 0.25 + 0.3 * Math.abs(Math.sin(p.life));

                drawingContext.beginPath();
                drawingContext.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                drawingContext.fillStyle = `rgba(${p.col[0]},${p.col[1]},${p.col[2]},${a})`;
                drawingContext.fill();
            });

            // Network edges + traveling dots
            edges.forEach(([a, b]) => {
                const na = nodes[a];
                const nb = nodes[b];

                const ax = na.rx * W;
                const ay = na.ry * H;
                const bx = nb.rx * W;
                const by = nb.ry * H;

                const pulse = Math.sin(t * 0.022 + a * 0.5) * 0.5 + 0.5;

                drawingContext.beginPath();
                drawingContext.moveTo(ax, ay);
                drawingContext.lineTo(bx, by);
                drawingContext.strokeStyle = `rgba(99,102,241,${0.05 + pulse * 0.07})`;
                drawingContext.lineWidth = 0.4 + pulse * 0.5;
                drawingContext.stroke();

                const tp = (t * 0.007 + a * 0.3) % 1;

                drawingContext.beginPath();
                drawingContext.arc(
                    ax + (bx - ax) * tp,
                    ay + (by - ay) * tp,
                    1.5,
                    0,
                    Math.PI * 2
                );
                drawingContext.fillStyle = `rgba(6,182,212,${0.4 + pulse * 0.5})`;
                drawingContext.fill();
            });

            // Nodes
            nodes.forEach((n, i) => {
                const nx = n.rx * W;
                const ny = n.ry * H;

                const pulse = 0.5 + 0.5 * Math.sin(t * 0.03 + i * 0.9);

                drawingContext.beginPath();
                drawingContext.arc(nx, ny, 2.5 + pulse * 0.8, 0, Math.PI * 2);
                drawingContext.fillStyle = `rgba(99,102,241,${0.35 + pulse * 0.35})`;
                drawingContext.fill();

                drawingContext.beginPath();
                drawingContext.arc(nx, ny, 6 + pulse * 2.5, 0, Math.PI * 2);
                drawingContext.fillStyle = `rgba(99,102,241,${0.05 + pulse * 0.05})`;
                drawingContext.fill();
            });

            t++;
            animId = requestAnimationFrame(draw);
        }

        draw();

        return () => {
            cancelAnimationFrame(animId);
            ro.disconnect();
        };
    }, []);

    return (
        <canvas
            ref={ref}
            style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                pointerEvents: 'none',
                zIndex: 0,
            }}
        />
    );
}
