import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import './NewProject.css';

function UploadProject() {
    const navigate = useNavigate();
    const [files, setFiles] = useState<{ name: string; type: string; meta: string }[]>([]);
    const [isDragging, setIsDragging] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFiles = () => {
        setFiles([
            { name: 'src', type: 'folder', meta: '156 files • 87.4 KB' },
            { name: 'authentication.py', type: 'file', meta: '1,247 lines • Python' },
            { name: 'payment_processor.js', type: 'file', meta: '892 lines • JavaScript' },
            { name: 'tests', type: 'folder', meta: '64 files • 24.8 KB' },
            { name: 'docs', type: 'folder', meta: '27 files • 12.3 KB' },
        ]);
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = () => setIsDragging(false);

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        handleFiles();
    };

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                <div className="up-wrapper">

                    {/* Header */}
                    <div className="cr-header">
                        <button className="cr-back-btn" onClick={() => { void navigate('/project/new'); }}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M19 12H5M12 19l-7-7 7-7" />
                            </svg>
                            Back
                        </button>
                        <div>
                            <h1 className="cr-title">Upload Local Project</h1>
                            <p className="cr-subtitle">Upload your project folder for analysis</p>
                        </div>
                    </div>

                    {/* Drop zone */}
                    <div
                        className={`up-dropzone ${isDragging ? 'up-dropzone-active' : ''}`}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={(e) => { void handleDrop(e); }}
                    >
                            <div className="up-drop-icon">
                                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15" />
                                    <path d="M17 8L12 3L7 8" />
                                    <path d="M12 3V15" />
                                </svg>
                            </div>
                            <h3 className="up-drop-title">Drag & Drop Project Folder</h3>
                            <p className="up-drop-desc">Drop your project folder here to start the upload process</p>

                            <div className="up-divider"><span>or</span></div>

                            <button
                                className="btn-primary up-browse-btn"
                                onClick={() => {
                                    fileInputRef.current?.click();
                                    void handleFiles();
                                }}
                            >
                                Browse Files
                            </button>
                            <input ref={fileInputRef} type="file" style={{ display: 'none' }} />

                            <p className="up-meta">
                                Supported formats: ZIP, TAR, GZ &nbsp;•&nbsp; Max size: 500 MB
                            </p>
                        </div>


                    {/* Project Preview (shown after files are selected) */}
                    {files.length > 0 && (
                        <div className="np-card">
                            <div className="card-header-row">
                                <div>
                                    <h3 style={{ color: 'var(--text-main)', margin: '0 0 0.2rem 0' }}>Project Structure Preview</h3>
                                    <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: 0 }}>Review the files that will be uploaded</p>
                                </div>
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
                                <button className="btn-secondary" onClick={() => setFiles([])}>Remove Files</button>
                                <button className="btn-primary" onClick={() => { void navigate('/project'); }}>Upload & Analyse</button>
                            </div>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}

export default UploadProject;
