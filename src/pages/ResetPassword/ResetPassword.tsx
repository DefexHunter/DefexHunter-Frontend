import { useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../../components/layout/Navbar';
import './ResetPassword.css';

function ResetPassword() {
    const [email, setEmail] = useState('');
    const [submitted, setSubmitted] = useState(false);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        // Simulate sending reset link
        console.log('Sending reset link to:', email);
        setSubmitted(true);
    };

    return (
        <div className="page-container">
            <Navbar />
            <div className="reset-wrapper">
                <div className="reset-card">
                    <div className="reset-header">
                        <h1 className="reset-title">Reset Password</h1>
                        <p className="reset-subtitle">
                            Enter your email to receive reset instructions
                        </p>
                    </div>

                    {!submitted ? (
                        <form className="reset-form" onSubmit={handleSubmit}>
                            <div className="form-group">
                                <label htmlFor="email">Email</label>
                                <input
                                    type="email"
                                    id="email"
                                    placeholder="name@company.com"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    required
                                />
                            </div>

                            <button type="submit" className="btn-submit">
                                Send Reset Link
                            </button>

                            <div className="reset-footer">
                                <Link to="/login" className="back-link">
                                    ← Back to Login
                                </Link>
                            </div>
                        </form>
                    ) : (
                        <div className="success-message">
                            <div className="success-icon">✉️</div>
                            <h3>Check your email</h3>
                            <p>
                                We have sent a password reset link to <strong>{email}</strong>.
                            </p>
                            <Link to="/login" className="btn-submit btn-link">
                                Back to Login
                            </Link>
                            <button
                                onClick={() => setSubmitted(false)}
                                className="resend-link"
                            >
                                Didn't receive the email? Click to resend
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

export default ResetPassword;
