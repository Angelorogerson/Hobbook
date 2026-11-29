import { Component, type ReactNode } from 'react'

// Catches crashes in the page below it so the app never shows a blank screen.
// Skeleton: the fallback screen and error reporting are added by the feature that owns this file.
export default class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }> {
  render() {
    return this.props.children
  }
}
