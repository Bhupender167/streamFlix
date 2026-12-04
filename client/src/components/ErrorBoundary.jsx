import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('StreamFlix UI error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#141414] text-white flex flex-col items-center justify-center px-4 text-center">
          <span className="font-display text-5xl text-[#E50914] tracking-wider mb-3">
            STREAMFLIX
          </span>
          <h1 className="text-xl font-bold mb-2">Something went wrong</h1>
          <p className="text-sm text-zinc-400 max-w-md mb-6">
            An unexpected error occurred while rendering this view. Reloading the page usually fixes it.
          </p>
          <button
            onClick={() => window.location.assign('/')}
            className="px-6 py-2.5 rounded bg-[#E50914] hover:bg-[#f6121d] text-sm font-bold text-white cursor-pointer"
          >
            Back to Home
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
