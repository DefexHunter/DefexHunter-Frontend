import { Component, type ErrorInfo, type ReactNode } from 'react';

type ErrorBoundaryProps = {
    children: ReactNode;
};

type ErrorBoundaryState = {
    error: Error | null;
};

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
    state: ErrorBoundaryState = {
        error: null,
    };

    static getDerivedStateFromError(error: Error): ErrorBoundaryState {
        return { error };
    }

    componentDidCatch(error: Error, info: ErrorInfo): void {
        console.error('Unhandled UI error', error, info);
    }

    handleReload = (): void => {
        window.location.reload();
    };

    render(): ReactNode {
        const { error } = this.state;

        if (!error) return this.props.children;

        return (
            <div className="unified-loading-overlay">
                <div className="unified-loading-container" role="alert">
                    <h1 style={{ margin: '0 0 0.75rem', color: 'var(--text-main)', fontSize: '1.35rem' }}>
                        Something went wrong
                    </h1>
                    <p style={{ margin: '0 0 1.25rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                        The page could not be rendered. Refresh the app and try again.
                    </p>
                    <button className="btn-primary-sm" type="button" onClick={this.handleReload}>
                        Reload
                    </button>
                </div>
            </div>
        );
    }
}
