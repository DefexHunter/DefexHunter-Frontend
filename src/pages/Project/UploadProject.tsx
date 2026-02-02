import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../../components/layout/Navbar';
import './NewProject.css';

function UploadProject() {
    const navigate = useNavigate();
    const [files, setFiles] = useState<any[]>([]); // Mocking file structure for preview
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Mock initial file load or after drop
    const handleFiles = () => {
        setFiles([
            { name: 'src', type: 'folder', meta: '156 files • 87.4 KB' },
            { name: 'authentication.py', type: 'file', meta: '1,247 lines • Python' },
            { name: 'payment_processor.js', type: 'file', meta: '892 lines • JavaScript' },
            { name: 'tests', type: 'folder', meta: '64 files • 24.8 KB' },
            { name: 'docs', type: 'folder', meta: '27 files • 12.3 KB' }
        ]);
    };

    return (
        <div className="page-container">
            <Navbar />
            <div className="new-project-container no-padding-top">
                <div className="content-wrapper">
                    {/* Header */}
                    <header className="np-header">
                        <div className="np-breadcrumb">
                            <span className="back-arrow" onClick={() => navigate('/project/new')}>←</span>
                            <div>
                                <h1 className="np-title">Upload Local Project</h1>
                                <p className="np-subtitle">Upload your project folder for analysis</p>
                            </div>
                        </div>
                        <div className="header-actions">
                            <div className="user-avatar-small"></div>
                        </div>
                    </header>

                    {/* Main Card: Intro */}
                    <div className="np-card highlight-card centered">
                        <div className="icon-box large">☁️</div>
                        <h2>Upload Your Project</h2>
                        <p>Drag and drop your project folder or browse to select files</p>
                    </div>

                    {/* Drag & Drop Area */}
                    <div className="np-card centered dashed-border">
                        <div className="icon-box medium">📁</div>
                        <h3 className="upload-title">Drag & Drop Project Folder</h3>
                        <p className="upload-desc">Drop your project folder here to start the upload process</p>

                        <div className="divider-text">OR</div>

                        <button
                            className="btn-outline"
                            onClick={() => {
                                fileInputRef.current?.click();
                                handleFiles(); // Simulate file selection
                            }}
                        >
                            Browse Files
                        </button>
                        <input ref={fileInputRef} type="file" style={{ display: 'none' }} />

                        <p className="upload-meta">
                            Supported formats: ZIP, TAR, GZ • Maximum size: 500 MB<br />
                            Your files are encrypted and secure
                        </p>
                    </div>

                    {/* Project Preview */}
                    {files.length > 0 && (
                        <div className="np-card">
                            <div className="card-header-row">
                                <h3>Project Structure Preview</h3>
                                <span className="badge-blue">247 files</span>
                            </div>

                            <div className="file-preview-list">
                                {files.map((file, i) => (
                                    <div key={i} className="preview-item">
                                        <div className="file-icon-box">
                                            {file.type === 'folder' ? '📁' : '📄'}
                                        </div>
                                        <div className="file-info">
                                            <div className="file-name">{file.name}</div>
                                            <div className="file-meta">{file.meta}</div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div className="action-row">
                                <button className="btn-secondary" onClick={() => navigate('/project')}>Cancel</button>
                                <button className="btn-primary" onClick={() => navigate('/project')}>Upload Project</button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

export default UploadProject;
