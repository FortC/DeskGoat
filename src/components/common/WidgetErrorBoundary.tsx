import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface Props {
  title?: string;
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class WidgetErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || "组件渲染异常" };
  }

  componentDidCatch(error: Error) {
    console.error("[DeskGoat WidgetErrorBoundary]", this.props.title, error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full rounded-2xl dg-glass p-4 flex flex-col items-center justify-center gap-2 text-center text-xs text-[var(--dg-fg-sec)]">
          <AlertTriangle className="w-5 h-5 text-amber-500" />
          <div className="font-semibold text-[var(--dg-fg)]">
            {this.props.title || "桌面组件"} 发生异常已隔离保护
          </div>
          <div className="text-[10.5px] text-[var(--dg-fg-muted)] max-w-[260px] truncate">
            {this.state.message}
          </div>
          <button
            onClick={() => this.setState({ hasError: false, message: "" })}
            className="mt-1 px-2.5 py-1 rounded-lg bg-[var(--dg-accent)] text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> 重新加载组件
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
