import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'غیر متوقع خرابی پیش آ گئی۔',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      let readableError = 'براہِ کرم صفحہ ریفریش کریں یا دوبارہ کوشش کریں۔';
      if (this.state.errorMessage.includes('Missing or insufficient permissions')) {
        readableError = 'رسائی کی اجازت نہیں ہے۔ براہِ کرم مجاز ایڈمن آئی ڈی سے لاگ ان چیک کریں۔';
      }
      return (
        <div className="min-h-screen bg-[#F6FAF6] flex items-center justify-center p-4" dir="rtl">
          <div className="w-full max-w-md bg-white border border-[#D5E6D8] rounded-2xl p-6 text-center space-y-4">
            <h2 className="text-xl font-bold text-[#112418]">معذرت، سسٹم میں خرابی پیش آئی</h2>
            <p className="text-sm text-[#3D5A47] leading-relaxed">{readableError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#15803D] text-white text-sm font-semibold rounded-xl hover:bg-[#166534] transition-colors min-h-[44px]"
            >
              صفحہ دوبارہ لوڈ کریں
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
