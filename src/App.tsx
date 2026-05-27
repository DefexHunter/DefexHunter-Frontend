import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProjectFlowProvider } from './context/ProjectFlowContext';
import ProtectedRoute from './components/common/ProtectedRoute';
import PublicRoute from './components/common/PublicRoute';
import Home from './pages/Home/Home';
import Dashboard from './pages/Dashboard/Dashboard';
import Login from './pages/Login/Login';
import SignUp from './pages/SignUp/SignUp';
import ResetPassword from './pages/ResetPassword/ResetPassword';
import Project from './pages/Project/Project';
import Analytics from './pages/Analytics/Analytics';
import Reports from './pages/Reports/Reports';
import Profile from './pages/Profile/Profile';
import AuthCallback from './pages/Auth/AuthCallback';
import NewProjectSelection from './pages/Project/NewProjectSelection';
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
                    <Routes>
                        {/* Public routes */}
                        <Route path="/" element={<Home />} />
                        <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
                        <Route path="/signup" element={<PublicRoute><SignUp /></PublicRoute>} />
                        <Route path="/reset-password" element={<PublicRoute><ResetPassword /></PublicRoute>} />
                        <Route path="/auth/callback" element={<AuthCallback />} />

                        {/* Protected routes */}
                        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                        <Route path="/project" element={<ProtectedRoute><Project /></ProtectedRoute>} />
                        <Route path="/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
                        <Route path="/reports" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
                        <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                        <Route path="/visual-analyzer" element={<ProtectedRoute><VisualAnalyzer /></ProtectedRoute>} />
                        <Route path="/textual-analyzer" element={<ProtectedRoute><TextualAnalyzer /></ProtectedRoute>} />
                        <Route path="/project/new" element={<ProtectedRoute><NewProjectSelection /></ProtectedRoute>} />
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
                    </Routes>
                </ProjectFlowProvider>
            </AuthProvider>
        </Router>
    );
}

export default App;
