import React from 'react';
import { ShieldAlert, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export default class FirebaseErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let friendly = 'Something went wrong while syncing with cloud services.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.operationType) {
        friendly = `Unable to complete ${parsed.operationType} action (${parsed.error || 'access denied'}).`;
      }
    } catch {
      if (error.message) friendly = error.message;
    }
    return { hasError: true, errorMessage: friendly };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4F8FF] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-3xl shadow-xl border border-red-100 p-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-black text-[#071B3A]">Session Sync Interrupted</h2>
            <p className="text-sm text-slate-600 leading-relaxed">{this.state.errorMessage}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                window.location.reload();
              }}
              className="inline-flex items-center space-x-2 bg-[#0757D5] hover:bg-blue-700 text-white font-bold px-5 py-3 rounded-xl shadow transition text-sm"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Reload Portal</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
