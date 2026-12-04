import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Rubix16 application error:', error);
  }

  private handleReload = (): void => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#f2f4f5] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-[#d8d8d8] rounded-[3px] p-7 shadow-sm text-center">
            <h1 className="text-xl font-semibold text-[#393b3d] mb-2">
              Something went wrong on Rubix16
            </h1>
            <p className="text-sm text-[#606266] mb-5 break-words">
              We ran into a connection or permission error while loading your session.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-5 py-2 bg-[#00a2ff] hover:bg-[#008ce0] text-white text-sm font-semibold rounded-[3px] transition-colors cursor-pointer whitespace-nowrap"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
