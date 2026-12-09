import { Component, type ErrorInfo, type ReactNode } from 'react'
import { reportError } from '../lib/report'

export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack)
    reportError(error)
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="screen">
        <div className="card auth-card">
          <h1>Something broke</h1>
          <p className="lead">Sorry. The problem has been noted. Reloading usually fixes it.</p>
          <button type="button" className="btn btn-block" onClick={() => location.reload()}>Reload</button>
        </div>
      </main>
    )
  }
}
