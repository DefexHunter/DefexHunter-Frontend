import './Loading.css';

interface LoadingProps {
    fullscreen?: boolean;
    message?: string;
}

export default function Loading({ fullscreen = true, message = 'Loading…' }: LoadingProps) {
    if (fullscreen) {
        return (
            <div className="unified-loading-overlay">
                <div className="unified-loading-container">
                    <div className="unified-spinner-container">
                        <div className="unified-spinner-glow" />
                        <div className="unified-spinner-ring" />
                        <div className="unified-spinner-ring-inner" />
                    </div>
                    <div className="unified-loading-text">{message}</div>
                </div>
            </div>
        );
    }

    return (
        <div className="unified-loading-inline">
            <div className="unified-spinner-container inline">
                <div className="unified-spinner-glow" />
                <div className="unified-spinner-ring" />
                <div className="unified-spinner-ring-inner" />
            </div>
            <div className="unified-loading-text inline">{message}</div>
        </div>
    );
}
