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
        <div className="min-h-screen bg-[#070a12] text-white flex flex-col items-center justify-center px-4 text-center">
          <span className="font-display text-4xl font-bold tracking-tight mb-3">
            Stream<span className="text-cyan-400">Flix</span>
          </span>
          <h1 className="text-xl font-bold mb-2">Something went wrong</h1>
          <p className="text-sm text-slate-400 max-w-md mb-6">
            An unexpected error occurred while rendering this view. Reloading the page usually fixes it.
          </p>
          <button
            onClick={() => window.location.assign('/')}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 text-sm font-bold text-white cursor-pointer"
          >
            Back to Home
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
