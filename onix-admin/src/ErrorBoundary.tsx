import { Component, type ReactNode } from 'react';
export class ErrorBoundary extends Component<
  {
    children: ReactNode;
  },
  {
    error: Error | null;
  }
> {
  state: {
    error: Error | null;
  } = { error: null };
  componentDidCatch(error: Error) {
    this.setState({ error });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="glass card stack">
        <h2>Страница не открылась</h2>
        <div className="error">{this.state.error.message}</div>
        <div>
          <button className="btn" onClick={() => this.setState({ error: null })}>
            Попробовать снова
          </button>
        </div>
      </div>
    );
  }
}
