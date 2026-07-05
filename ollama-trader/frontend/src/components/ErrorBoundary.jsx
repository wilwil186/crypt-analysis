import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center p-6">
          <div className="bg-gray-800 p-8 rounded-lg max-w-md text-center">
            <h2 className="text-2xl font-bold mb-4">Algo salió mal</h2>
            <p className="text-gray-400 mb-6">{String(this.state.error)}</p>
            <button
              onClick={this.handleReset}
              className="bg-blue-600 hover:bg-blue-700 px-6 py-2 rounded font-bold"
            >
              Reintentar
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
