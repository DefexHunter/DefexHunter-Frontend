import { FaExclamationTriangle } from 'react-icons/fa';

type AnalysisFailureStateProps = {
    title: string;
    message: string;
    onRetry?: () => void;
};

export default function AnalysisFailureState({ title, message, onRetry }: AnalysisFailureStateProps) {
    return (
        <div className="content-card project-state-card">
            <div className="project-state-content">
                <div className="project-state-icon" style={{ color: '#ef4444' }}>
                    <FaExclamationTriangle aria-hidden="true" />
                </div>
                <h3>{title}</h3>
                <p className="light-text">{message}</p>
                {onRetry && (
                    <button className="btn-primary-sm" style={{ marginTop: '1rem' }} type="button" onClick={onRetry}>
                        Run again
                    </button>
                )}
            </div>
        </div>
    );
}
