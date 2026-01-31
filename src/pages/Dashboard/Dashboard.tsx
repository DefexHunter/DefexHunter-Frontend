import { useState, useEffect } from 'react';
import Sidebar from '../../components/layout/Sidebar';
import './Dashboard.css';

interface Issue {
    id: string;
    file: string;
    category: string;
    severity: 'error' | 'warning' | 'note';
    message: string;
    tags: string[];
    risk: number;
    code: string;
    llm_analysis: {
        summary: string;
        classification: string;
        fix: string;
    };
}

interface Asset {
    name: string;
    riskLevel: 'high' | 'medium' | 'low';
    threats: number;
    children?: Asset[];
    issues?: Issue[];  // Only for files (leaf nodes)
}

function Dashboard() {
    const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
    const [collapsingRows, setCollapsingRows] = useState<Set<string>>(new Set());
    const [sortOrder, setSortOrder] = useState<'default' | 'risk-threat' | 'threat-risk'>('default');
    const [showSortDropdown, setShowSortDropdown] = useState(false);
    const [expandedThreats, setExpandedThreats] = useState<Set<string>>(new Set());

    // Mock hierarchical data representing folders and files from SAST analysis
    // Note: For folders, riskLevel = max risk of children, threats = sum of children's threats
    const alertsDataRaw: Asset[] = [
        {
            name: 'SAST/',
            riskLevel: 'high',
            threats: 13,
            children: [
                {
                    name: 'python/',
                    riskLevel: 'high',
                    threats: 13,
                    children: [
                        {
                            name: 'injection/',
                            riskLevel: 'high',
                            threats: 4,
                            children: [
                                {
                                    name: 'serverside-template-injection.py',
                                    riskLevel: 'high',
                                    threats: 1,
                                    issues: [
                                        {
                                            id: 'ssti-1',
                                            file: 'SAST/python/injection/serverside-template-injection.py:8',
                                            category: 'error',
                                            severity: 'error',
                                            message: 'This template construction depends on a user-provided value.',
                                            tags: ['security', 'external/cwe/cwe-074'],
                                            risk: 5.0,
                                            code: 'def hello():\n    username = request.args.get(\'username\')\n    template = f"<p>Hello {username}</p>"\n    return render_template_string(template)',
                                            llm_analysis: {
                                                summary: 'The code is vulnerable to server-side template injection due to direct user input usage in a template string.',
                                                classification: 'True positive — User input is directly used in a template string without proper sanitization.',
                                                fix: 'Use a safe string interpolation method or template engine that prevents code injection, such as Jinja2\'s {{ }} syntax.'
                                            }
                                        }
                                    ]
                                },
                                {
                                    name: 'ldap-injection.py',
                                    riskLevel: 'high',
                                    threats: 1,
                                    issues: [
                                        {
                                            id: 'ldap-1',
                                            file: 'SAST/python/injection/ldap-injection.py:16',
                                            category: 'error',
                                            severity: 'error',
                                            message: 'LDAP query parameter (filter) depends on a user-provided value.',
                                            tags: ['security', 'external/cwe/cwe-090'],
                                            risk: 5.0,
                                            code: 'search_filter = "(&(objectClass=user)(uid="+username+"))"\nldap_connection = ldap.initialize("ldap://localhost:389")\nuser = ldap_connection.search_s("dc=example,dc=org", ldap.SCOPE_SUBTREE, search_filter)',
                                            llm_analysis: {
                                                summary: 'The LDAP query parameter (filter) depends on a user-provided value, making it vulnerable to LDAP injection.',
                                                classification: 'True positive — User input is directly concatenated into the LDAP filter.',
                                                fix: 'Use parameterized queries or the ldap3 library which supports parameterized queries.'
                                            }
                                        }
                                    ]
                                },
                                {
                                    name: 'dynamic-code-injection.py',
                                    riskLevel: 'high',
                                    threats: 1,
                                    issues: [
                                        {
                                            id: 'dci-1',
                                            file: 'SAST/python/injection/dynamic-code-injection.py:8',
                                            category: 'error',
                                            severity: 'error',
                                            message: 'This code execution depends on a user-provided value.',
                                            tags: ['security', 'external/cwe/cwe-094', 'external/cwe/cwe-095'],
                                            risk: 5.0,
                                            code: '@app.route("/")\ndef example():\n    operation = request.args.get("operation")\n    eval(f"product_{operation}()")\n    return "OK"',
                                            llm_analysis: {
                                                summary: 'The code executes a user-provided string as Python code, potentially leading to a code injection vulnerability.',
                                                classification: 'True positive — The code directly executes a user-provided value using eval().',
                                                fix: 'Replace eval() with a safe method to dynamically call a function, such as using a dictionary to map operation names to function pointers.'
                                            }
                                        }
                                    ]
                                },
                                {
                                    name: 'logging-injection.py',
                                    riskLevel: 'low',
                                    threats: 1,
                                    issues: [
                                        {
                                            id: 'log-1',
                                            file: 'SAST/python/injection/logging-injection.py:5',
                                            category: 'recommendation',
                                            severity: 'note',
                                            message: 'Import of \'logging\' is not used.',
                                            tags: ['quality', 'maintainability', 'useless-code'],
                                            risk: 0.5,
                                            code: 'import logging\n\napp = Flask(__name__)',
                                            llm_analysis: {
                                                summary: 'The logging import is not used in the code, indicating a potential false positive.',
                                                classification: 'False positive — The code snippet explicitly mentions using untrusted data for log entries, implying the logging import is intentionally being used.',
                                                fix: 'No change needed. The logging import is being used intentionally for logging untrusted data.'
                                            }
                                        }
                                    ]
                                }
                            ]
                        },
                        {
                            name: 'ciphers/',
                            riskLevel: 'medium',
                            threats: 5,
                            children: [
                                {
                                    name: 'pycryptodomex.py',
                                    riskLevel: 'medium',
                                    threats: 3,
                                    issues: [
                                        {
                                            id: 'crypto-1',
                                            file: 'SAST/python/ciphers/pycryptodomex.py:15',
                                            category: 'warning',
                                            severity: 'warning',
                                            message: 'This assignment to \'cipher\' is unnecessary as it is redefined before this value is used.',
                                            tags: ['quality', 'maintainability', 'useless-code', 'external/cwe/cwe-563'],
                                            risk: 1.8,
                                            code: 'cipher = DES.new(key, DES.MODE_OFB)\ncipher = DES3.new(key, DES3.MODE_CFB)\ncipher = ARC2.new(key, ARC2.MODE_CFB)',
                                            llm_analysis: {
                                                summary: 'The CodeQL analysis incorrectly flags the assignment to cipher as unnecessary due to redefinition, but it is actually a necessary assignment to create a cipher object.',
                                                classification: 'True positive — The issue is a warning, but it\'s a false positive in this context.',
                                                fix: 'No change needed. The assignment to cipher is necessary for creating a cipher object, and the warning is incorrect.'
                                            }
                                        }
                                    ]
                                },
                                {
                                    name: 'pyca.py',
                                    riskLevel: 'low',
                                    threats: 1,
                                    issues: [
                                        {
                                            id: 'pyca-1',
                                            file: 'SAST/python/ciphers/pyca.py:9',
                                            category: 'recommendation',
                                            severity: 'note',
                                            message: 'Import of \'modes\' is not used.',
                                            tags: ['quality', 'maintainability', 'useless-code'],
                                            risk: 0.5,
                                            code: 'from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes',
                                            llm_analysis: {
                                                summary: 'The modes import is not used in the code.',
                                                classification: 'True positive — unused import.',
                                                fix: 'Remove the unused import statement: del modes or simply remove modes from the import line.'
                                            }
                                        }
                                    ]
                                }
                            ]
                        },
                        {
                            name: 'verification/',
                            riskLevel: 'medium',
                            threats: 3,
                            children: [
                                {
                                    name: 'ssl-standard.py',
                                    riskLevel: 'medium',
                                    threats: 2,
                                    issues: [
                                        {
                                            id: 'ssl-1',
                                            file: 'SAST/python/verification/ssl-standard.py:7',
                                            category: 'warning',
                                            severity: 'warning',
                                            message: 'This assignment to \'ctx\' is unnecessary as it is redefined before this value is used.',
                                            tags: ['quality', 'maintainability', 'useless-code', 'external/cwe/cwe-563'],
                                            risk: 1.65,
                                            code: 'ctx = ssl._create_unverified_context()\nctx = ssl._create_stdlib_context()\nctx = ssl.create_default_context()',
                                            llm_analysis: {
                                                summary: 'The assignment to ctx is unnecessary as it is redefined before this value is used.',
                                                classification: 'True positive — The code redefines ctx before using the first assigned value.',
                                                fix: 'Remove the unnecessary assignment: import ssl\nctx = ssl.create_default_context()'
                                            }
                                        }
                                    ]
                                },
                                {
                                    name: 'pyjwt.py',
                                    riskLevel: 'low',
                                    threats: 1,
                                    issues: [
                                        {
                                            id: 'jwt-1',
                                            file: 'SAST/python/verification/pyjwt.py:7',
                                            category: 'recommendation',
                                            severity: 'note',
                                            message: 'Import of \'pyjwt\' is not used.',
                                            tags: ['quality', 'maintainability', 'useless-code'],
                                            risk: 0.5,
                                            code: 'import pyjwt\n\njwt.decode(token, verify = False)',
                                            llm_analysis: {
                                                summary: 'The pyjwt library is imported but not used, despite being used in the code snippet.',
                                                classification: 'False positive — The pyjwt library is indeed used in the code snippet.',
                                                fix: 'No change needed.'
                                            }
                                        }
                                    ]
                                }
                            ]
                        },
                        {
                            name: 'print-password.py',
                            riskLevel: 'high',
                            threats: 1,
                            issues: [
                                {
                                    id: 'pwd-1',
                                    file: 'SAST/python/print-password.py:4',
                                    category: 'error',
                                    severity: 'error',
                                    message: 'This expression logs sensitive data (password) as clear text.',
                                    tags: ['security', 'external/cwe/cwe-312', 'external/cwe/cwe-359', 'external/cwe/cwe-532'],
                                    risk: 5.0,
                                    code: 'def insecure_function(password):\n    print("Received password: " + password)',
                                    llm_analysis: {
                                        summary: 'The function insecure_function logs sensitive password data as clear text.',
                                        classification: 'True positive — Sensitive data is being logged in plaintext.',
                                        fix: 'Replace with a secure logging mechanism, such as hashing or encrypting the password, or use a secure logging library.'
                                    }
                                }
                            ]
                        }
                    ]
                }
            ]
        }
    ];

    // Risk level priority for sorting
    const riskPriority = { high: 3, medium: 2, low: 1 };

    // Recursive sort function
    const sortAssets = (assets: Asset[]): Asset[] => {
        if (sortOrder === 'default') return assets;

        return [...assets]
            .sort((a, b) => {
                if (sortOrder === 'risk-threat') {
                    // First sort by risk level (high to low)
                    const riskDiff = riskPriority[b.riskLevel] - riskPriority[a.riskLevel];
                    if (riskDiff !== 0) return riskDiff;

                    // Then sort by threat count (high to low)
                    return b.threats - a.threats;
                } else {
                    // sortOrder === 'threat-risk'
                    // First sort by threat count (high to low)
                    const threatDiff = b.threats - a.threats;
                    if (threatDiff !== 0) return threatDiff;

                    // Then sort by risk level (high to low)
                    return riskPriority[b.riskLevel] - riskPriority[a.riskLevel];
                }
            })
            .map(asset => ({
                ...asset,
                children: asset.children ? sortAssets(asset.children) : undefined
            }));
    };

    const alertsData = sortAssets(alertsDataRaw);

    const handleSortSelect = (order: 'risk-threat' | 'threat-risk') => {
        setSortOrder(order);
        setShowSortDropdown(false);
    };

    const clearSort = () => {
        setSortOrder('default');
        setShowSortDropdown(false);
    };

    // Close dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as HTMLElement;
            if (!target.closest('.sort-dropdown-container')) {
                setShowSortDropdown(false);
            }
        };

        if (showSortDropdown) {
            document.addEventListener('mousedown', handleClickOutside);
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [showSortDropdown]);

    const toggleRow = (path: string) => {
        const newExpanded = new Set(expandedRows);
        const newCollapsing = new Set(collapsingRows);

        if (newExpanded.has(path)) {
            // Collapsing - add to collapsing set
            newCollapsing.add(path);
            setCollapsingRows(newCollapsing);

            // Remove from expanded after animation delay
            setTimeout(() => {
                newExpanded.delete(path);
                setExpandedRows(newExpanded);
                newCollapsing.delete(path);
                setCollapsingRows(newCollapsing);
            }, 250); // Match animation duration
        } else {
            // Expanding
            newExpanded.add(path);
            setExpandedRows(newExpanded);
        }
    };

    const toggleThreats = (path: string) => {
        const newExpandedThreats = new Set(expandedThreats);
        if (newExpandedThreats.has(path)) {
            newExpandedThreats.delete(path);
        } else {
            newExpandedThreats.add(path);
        }
        setExpandedThreats(newExpandedThreats);
    };

    const renderThreatRow = (issue: Issue, level: number): React.JSX.Element => {
        return (
            <tr key={issue.id} className={`threat-row level-${level + 1}`}>
                <td colSpan={3}>
                    <div style={{ paddingLeft: `${(level + 1) * 20}px` }} className="threat-details">
                        <div className="threat-header">
                            <span className={`severity-badge ${issue.severity}`}>{issue.severity.toUpperCase()}</span>
                            <span className={`classification-badge ${issue.llm_analysis.classification.toLowerCase().includes('true positive') ? 'tp' : 'fp'}`}>
                                {issue.llm_analysis.classification.toLowerCase().includes('true positive') ? 'TP' : 'FP'}
                            </span>
                            <span className="threat-message">{issue.message}</span>
                        </div>
                        <div className="threat-summary">
                            <strong>Summary:</strong> {issue.llm_analysis.summary}
                        </div>
                        <div className="threat-code">
                            <strong>Code:</strong>
                            <pre>{issue.code}</pre>
                        </div>
                        <div className="threat-fix">
                            <strong>Fix:</strong> {issue.llm_analysis.fix}
                        </div>
                        <div className="threat-tags">
                            {issue.tags.map(tag => (
                                <span key={tag} className="tag">{tag}</span>
                            ))}
                        </div>
                    </div>
                </td>
            </tr>
        );
    };

    const renderAssetRow = (asset: Asset, level: number = 0, parentPath: string = ''): React.JSX.Element => {
        const currentPath = parentPath ? `${parentPath}/${asset.name}` : asset.name;
        const hasChildren = asset.children && asset.children.length > 0;
        const isExpanded = expandedRows.has(currentPath);
        const hasIssues = asset.issues && asset.issues.length > 0;
        const threatsExpanded = expandedThreats.has(currentPath);

        // Check if any ancestor is collapsing by checking all parent paths
        const isChildOfCollapsingParent = () => {
            if (!parentPath) return false;

            // Check all ancestor paths
            const pathParts = currentPath.split('/');
            for (let i = 1; i < pathParts.length; i++) {
                const ancestorPath = pathParts.slice(0, i).join('/');
                if (collapsingRows.has(ancestorPath)) {
                    return true;
                }
            }
            return false;
        };

        return (
            <>
                <tr key={currentPath} className={`asset-row level-${level} ${isExpanded ? 'expanded' : ''} ${isChildOfCollapsingParent() ? 'collapsing' : ''}`}>
                    <td>
                        <div style={{ paddingLeft: `${level * 20}px`, display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {hasChildren && (
                                <span
                                    onClick={() => toggleRow(currentPath)}
                                    className={`expand-arrow ${isExpanded ? 'expanded' : ''}`}
                                >
                                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M4 2L8 6L4 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                </span>
                            )}
                            {!hasChildren && <span style={{ width: '16px', display: 'inline-block' }}></span>}
                            <span>{asset.name}</span>
                        </div>
                    </td>
                    <td>
                        <span className={`badge ${asset.riskLevel}`}>
                            {asset.riskLevel.charAt(0).toUpperCase() + asset.riskLevel.slice(1)}
                        </span>
                    </td>
                    <td>{asset.threats}</td>
                    <td>
                        {hasIssues && (
                            <button
                                onClick={() => toggleThreats(currentPath)}
                                className={`identify-threats-btn ${threatsExpanded ? 'expanded' : ''}`}
                                title="Identify Threats"
                            >
                                <span>Identify Threats</span>
                            </button>
                        )}
                    </td>
                </tr>
                {hasChildren && (isExpanded || collapsingRows.has(currentPath)) && asset.children!.map(child =>
                    renderAssetRow(child, level + 1, currentPath)
                )}
                {hasIssues && threatsExpanded && asset.issues!.map(issue =>
                    renderThreatRow(issue, level)
                )}
            </>
        );
    };

    return (
        <div className="dashboard-container">
            <Sidebar />

            <main className="dashboard-main">
                <header className="dashboard-header">
                    <div>
                        <h1 className="page-title">Dashboard</h1>
                        <p className="page-subtitle">Overview of your security posture</p>
                    </div>
                    <div className="header-actions">
                        <button className="btn-secondary">Export Report</button>
                        <button className="btn-primary">+ Add Asset</button>
                    </div>
                </header>

                {/* Stats Grid */}
                <div className="stats-grid">
                    <div className="stat-card">
                        <div className="stat-header">
                            <span className="stat-label">Total Assets</span>
                            <span className="stat-icon info">📦</span>
                        </div>
                        <div className="stat-value">1,248</div>
                        <div className="stat-trend positive">
                            <span>↑ 12%</span> from last month
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-header">
                            <span className="stat-label">Active Threats</span>
                            <span className="stat-icon danger">⚠️</span>
                        </div>
                        <div className="stat-value">23</div>
                        <div className="stat-trend negative">
                            <span>↑ 5</span> new detected
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-header">
                            <span className="stat-label">Risk Score</span>
                            <span className="stat-icon text-accent">🎯</span>
                        </div>
                        <div className="stat-value">B+</div>
                        <div className="stat-trend positive">
                            <span>Improved</span> from B-
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-header">
                            <span className="stat-label">Uptime</span>
                            <span className="stat-icon success">⚡</span>
                        </div>
                        <div className="stat-value">99.9%</div>
                        <div className="stat-trend neutral">
                            <span>Stable</span> last 30 days
                        </div>
                    </div>
                </div>

                {/* Content Area Placeholders */}
                <div className="dashboard-content">
                    <div className="content-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                            <h3 style={{ margin: 0 }}>Recent Analysis</h3>
                            <div className="sort-dropdown-container">
                                <button
                                    onClick={() => setShowSortDropdown(!showSortDropdown)}
                                    className={`sort-button ${sortOrder !== 'default' ? 'active' : ''}`}
                                >
                                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M3 5L8 10L13 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                    {sortOrder === 'default' && 'Sort'}
                                    {sortOrder === 'risk-threat' && 'Risk → Threats'}
                                    {sortOrder === 'threat-risk' && 'Threats → Risk'}
                                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ marginLeft: '4px' }}>
                                        <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                </button>
                                {showSortDropdown && (
                                    <div className="sort-dropdown-menu">
                                        <div
                                            className={`sort-dropdown-item ${sortOrder === 'risk-threat' ? 'active' : ''}`}
                                            onClick={() => handleSortSelect('risk-threat')}
                                        >
                                            <span className="sort-label">Risk → Threats</span>
                                            <span className="sort-description">Sort by risk level, then threats</span>
                                        </div>
                                        <div
                                            className={`sort-dropdown-item ${sortOrder === 'threat-risk' ? 'active' : ''}`}
                                            onClick={() => handleSortSelect('threat-risk')}
                                        >
                                            <span className="sort-label">Threats → Risk</span>
                                            <span className="sort-description">Sort by threat count, then risk</span>
                                        </div>
                                        {sortOrder !== 'default' && (
                                            <>
                                                <div className="sort-dropdown-divider"></div>
                                                <div
                                                    className="sort-dropdown-item clear"
                                                    onClick={clearSort}
                                                >
                                                    <span className="sort-label">Clear Sort</span>
                                                </div>
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="table-wrapper">
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Asset</th>
                                        <th>Risk Level</th>
                                        <th>Number of Threats</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {alertsData.map(asset => renderAssetRow(asset))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="content-card map-placeholder">
                        <h3>Global Threat Map</h3>
                        <div className="placeholder-box">
                            Map Visualization Component
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}

export default Dashboard;
