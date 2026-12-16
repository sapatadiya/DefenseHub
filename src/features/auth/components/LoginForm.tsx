import { AlertCircle, Eye, EyeOff, Loader2, LogIn } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useLogin } from '../hooks/useLogin';

export function LoginForm() {
  const { login, isLoading, progress, error, failures } = useLogin();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isLoading) return;
    void login({ email: email.trim(), password });
  };

  return (
    <form className="login-form" onSubmit={handleSubmit}>
      <label className="field">
        <span className="field-label">Email</span>
        <input
          className="field-input"
          type="email"
          name="email"
          autoComplete="username"
          placeholder="you@company.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={isLoading}
          required
          autoFocus
        />
      </label>

      <label className="field">
        <span className="field-label">Password</span>
        <span className="field-password">
          <input
            className="field-input"
            type={showPassword ? 'text' : 'password'}
            name="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={isLoading}
            required
          />
          <button
            type="button"
            className="icon-button field-password-toggle"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            tabIndex={-1}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </span>
      </label>

      {error && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={18} />
          <div>
            <p>{error}</p>
            {failures.length > 0 && (
              <details>
                <summary>Details per server</summary>
                <ul>
                  {failures.map(({ server, message }) => (
                    <li key={server.id}>
                      <strong>{server.name}:</strong> {message}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        </div>
      )}

      <button type="submit" className="btn btn-primary btn-block" disabled={isLoading}>
        {isLoading ? (
          <>
            <Loader2 size={18} className="spin" />
            Signing in… {progress.done}/{progress.total}
          </>
        ) : (
          <>
            <LogIn size={18} />
            Sign in
          </>
        )}
      </button>
    </form>
  );
}
