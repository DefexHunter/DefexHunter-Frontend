import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProjectFlowProvider } from './context/ProjectFlowContext';
import ErrorBoundary from './components/common/ErrorBoundary';
import NotFound from './components/common/NotFound';
import ProtectedRoute from './components/common/ProtectedRoute';
import PublicRoute from './components/common/PublicRoute';
import Home from './pages/Home/Home';
import Dashboard from './pages/Dashboard/Dashboard';
import Login from './pages/Login/Login';
import SignUp from './pages/SignUp/SignUp';
import Project from './pages/Project/Project';
import Profile from './pages/Profile/Profile';
import AuthCallback from './pages/Auth/AuthCallback';
import Logout from './pages/Auth/Logout';
import ConnectRepository from './pages/Project/ConnectRepository';
import ProjectLayout from './pages/Project/ProjectLayout';
import ProjectDetails from './pages/Project/ProjectDetails';
import MetricsResults from './pages/Project/MetricsResults';
import DefectPrediction from './pages/Project/DefectPrediction';
import ModuleAnalysis from './pages/Project/ModuleAnalysis';
import StaticAnalysis from './pages/Project/StaticAnalysis';
import VisualAnalyzer from './pages/Project/VisualAnalyzer';
import TextualAnalyzer from './pages/Project/TextualAnalyzer';
import AnalysisResult from './pages/Project/AnalysisResult';

function App() {
    return (
        <Router>
            <AuthProvider>
                <ProjectFlowProvider>
                    <ErrorBoundary>
                        <Routes>
                            {/* Public routes */}
                            <Route path="/" element={<Home />} />
                            <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
                            <Route path="/signup" element={<PublicRoute><SignUp /></PublicRoute>} />
                            <Route path="/auth/callback" element={<AuthCallback />} />
                            <Route path="/logout" element={<Logout />} />

                            {/* Protected routes */}
                            <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                            <Route path="/project" element={<ProtectedRoute><Project /></ProtectedRoute>} />
                            <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                            <Route path="/visual-analyzer" element={<ProtectedRoute><VisualAnalyzer /></ProtectedRoute>} />
                            <Route path="/textual-analyzer" element={<ProtectedRoute><TextualAnalyzer /></ProtectedRoute>} />
                            <Route path="/project/new" element={<ProtectedRoute><Navigate to="/project/new/connect" replace /></ProtectedRoute>} />
                            <Route path="/project/new/connect" element={<ProtectedRoute><ConnectRepository /></ProtectedRoute>} />
                            <Route path="/project/:id" element={<ProtectedRoute><ProjectLayout /></ProtectedRoute>}>
                                <Route index element={<ProjectDetails />} />
                                <Route path="metrics" element={<MetricsResults />} />
                                <Route path="predictions" element={<DefectPrediction />} />
                                <Route path="analysis/*" element={<ModuleAnalysis />} />
                                <Route path="static-analysis" element={<StaticAnalysis />} />
                                <Route path="analysis-result" element={<AnalysisResult />} />
                                <Route path="visual-analyzer" element={<Navigate to="/visual-analyzer" replace />} />
                                <Route path="textual-analyzer" element={<Navigate to="/textual-analyzer" replace />} />
                            </Route>
                            <Route path="*" element={<NotFound />} />
                        </Routes>
                    </ErrorBoundary>
                </ProjectFlowProvider>
            </AuthProvider>
        </Router>
    );
}

export default App;
