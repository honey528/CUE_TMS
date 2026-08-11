import React from "react";

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Uncaught React Error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: "30px", background: "#ffffff", borderRadius: "12px", border: "1px solid #fca5a5", boxShadow: "0 4px 12px rgba(0,0,0,0.05)", margin: "20px", maxWidth: "800px" }}>
          <h2 style={{ color: "#dc2626", margin: "0 0 12px 0", fontSize: "18px", fontWeight: "700" }}>
            Page Rendering Notice
          </h2>
          <p style={{ color: "#475569", fontSize: "14px", marginBottom: "12px" }}>
            An unexpected error occurred while rendering this section:
          </p>
          <pre style={{ background: "#fef2f2", color: "#991b1b", padding: "12px", borderRadius: "6px", fontSize: "12px", overflowX: "auto", border: "1px solid #fecaca" }}>
            {this.state.error?.toString() || "Unknown rendering error"}
          </pre>
          <button
            className="btn btn-primary"
            style={{ marginTop: "16px", padding: "8px 20px", borderRadius: "6px" }}
            onClick={() => {
              this.setState({ hasError: false, error: null });
              window.location.reload();
            }}
          >
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
