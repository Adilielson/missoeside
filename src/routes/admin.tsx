import { createFileRoute, Link, useNavigate, useLocation, Outlet } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { 
  Briefcase,
  Users,
  LogOut, 
  Menu, 
  X,
  Shield,
  Loader2,
  Calendar,
  FileText,
  UserCircle,
  BarChart3,
  LayoutDashboard,
  HandCoins,
  Megaphone,
  MessageCircle,
  Mail
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { logAdminAction } from "@/hooks/useAdminLogger";
import { toast } from "sonner";

export const Route = createFileRoute("/admin")({
  component: AdminLayout,
});


const menuItems = [
  { id: "dashboard", label: "Visão Geral", icon: LayoutDashboard, path: "/admin" },
  { id: "projects", label: "Projetos / Missões", icon: Briefcase, path: "/admin/projects" },
  { id: "events", label: "Eventos", icon: Calendar, path: "/admin/events" },
  { id: "posts", label: "News", icon: FileText, path: "/admin/posts" },
  { id: "team", label: "Equipe", icon: UserCircle, path: "/admin/team" },
  { id: "analytics", label: "Acompanhamento", icon: BarChart3, path: "/admin/analytics" },
  { id: "donations", label: "Doações por Projeto", icon: HandCoins, path: "/admin/donations", adminOnly: true },
  { id: "campaigns", label: "Campanhas", icon: Megaphone, path: "/admin/campaigns", adminOnly: true },
  { id: "automations", label: "Comunicação · Automações", icon: MessageCircle, path: "/admin/automations", adminOnly: true },
  { id: "history", label: "Histórico", icon: Shield, path: "/admin/history" },
  { id: "newsletter", label: "Newsletter", icon: Mail, path: "/admin/newsletter", adminOnly: true },
  { id: "users", label: "Usuários", icon: Users, path: "/admin/users" },
];

function AdminLayout() {
  const [loading, setLoading] = useState(true);
  const [authed, setAuthed] = useState(false);
  const [userPermissions, setUserPermissions] = useState<string[]>([]);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    
    checkAdmin();
    
    // Subscribe to auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setAuthed(false);
        setUserPermissions([]);
        setUserRole(null);
        setSidebarOpen(false);
        navigate({ to: "/admin/login", replace: true });
      } else if (session) {
        checkAdmin();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  async function checkAdmin() {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        setAuthed(false);
        setUserPermissions([]);
        setLoading(false);
        if (location.pathname !== "/admin/login") {
          navigate({ to: "/admin/login" });
        }
        return;
      }

      // Buscar perfil para verificar permissões
      const { data: profile } = await supabase
        .from("profiles")
        .select("role, permissions")
        .eq("id", session.user.id)
        .single();

      if (profile) {
        setUserRole(profile.role);
        // Normalizar permissões
        let permissions = profile.permissions || [];
        
        // Se for admin, garante todas as permissões se não estiverem definidas
        if (profile.role === 'admin' && permissions.length === 0) {
          permissions = ['dashboard', 'projects', 'events', 'posts', 'team', 'analytics', 'history', 'newsletter', 'users'];
        }

        // Histórico e Analytics devem ser visíveis para todo usuário que acessa o admin
        if (!permissions.includes('history')) {
          permissions = [...permissions, 'history'];
        }

        // O Dashboard é a página inicial de qualquer pessoa autenticada no painel.
        if (permissions.length > 0 && !permissions.includes('dashboard')) {
          permissions = ['dashboard', ...permissions];
        }

        // Analytics deve ser visível para todo usuário que acessa o admin
        if (!permissions.includes('analytics')) {
          permissions = [...permissions, 'analytics'];
        }

        // Relatórios financeiros exigem papel admin e RLS de donations.
        if (profile.role === 'admin' && !permissions.includes('donations')) {
          permissions = [...permissions, 'donations'];
        }
        if (profile.role === 'admin' && !permissions.includes('campaigns')) {
          permissions = [...permissions, 'campaigns'];
        }
        if (profile.role === 'admin' && !permissions.includes('automations')) {
          permissions = [...permissions, 'automations'];
        }
        setUserPermissions(permissions);
        
        // Se estiver em uma rota que não tem permissão, redireciona para a primeira permitida
        const currentPath = location.pathname;
        const availableItems = menuItems.filter(item => 
          item.id === 'dashboard' || permissions.includes(item.id)
        );

        const normalizePath = (p: string) => p.replace(/\/$/, "");
        const currentPathNormalized = normalizePath(currentPath);

        // Se o usuário está logado mas tenta acessar algo que não pode
        if (currentPathNormalized.startsWith("/admin") && currentPathNormalized !== "/admin/login") {
          const currentItem = menuItems.find(item => normalizePath(item.path) === currentPathNormalized);
          
          // /admin permanece na Visão Geral, mesmo quando o perfil não pode editar Projetos.

          // Se estamos em outra rota específica e ele não tem permissão
          if (currentItem && currentItem.id !== 'dashboard' && !permissions.includes(currentItem.id)) {
            const firstRestrictedItem = menuItems.find(item => item.id !== 'dashboard' && permissions.includes(item.id));
            if (firstRestrictedItem) {
              navigate({ to: firstRestrictedItem.path as any });
              return;
            } else {
              // Se não tem nenhuma permissão específica, desloga para evitar loop
              await supabase.auth.signOut();
              return;
            }
          }
        }
      }

      setAuthed(true);
      void logAdminAction('admin_access');
    } catch (error) {
      console.error("Error checking admin:", error);
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setAuthed(false);
      setUserPermissions([]);
      setUserRole(null);
      setSidebarOpen(false);
      navigate({ to: "/admin/login", replace: true });
    } catch (error) {
      console.error("Erro ao encerrar sessão administrativa:", error);
      toast.error("Não foi possível sair da conta. Tente novamente.");
    } finally {
      setLoggingOut(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a1628] flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-[#e8440c] animate-spin" />
      </div>
    );
  }

  if (!authed && location.pathname !== "/admin/login") {
    return (
      <div className="min-h-screen bg-[#0a1628] flex items-center justify-center text-white p-4 text-center">
        <div>
          <Shield className="w-12 h-12 text-[#e8440c] mx-auto mb-4 opacity-20" />
          <h2 className="text-xl font-bold mb-2">Redirecionando para o login...</h2>
          <p className="text-white/40 text-sm mb-6">Você precisa estar autenticado para acessar esta área.</p>
          <div className="flex flex-col gap-3">
            <Loader2 className="w-6 h-6 text-[#e8440c] animate-spin mx-auto" />
            <Link 
              to="/admin/login" 
              className="text-xs text-[#e8440c] hover:underline mt-4"
            >
              Clique aqui se não for redirecionado
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (location.pathname === "/admin/login") {
    return <Outlet />;
  }

  const filteredMenuItems = menuItems.filter(item => {
    if ((item as any).adminOnly && userRole !== 'admin') return false;
    return item.id === 'dashboard' || userPermissions.includes(item.id);
  });

  return (
    <div className="min-h-screen bg-[#0a1628] text-white flex overflow-x-hidden">
      {/* Sidebar Mobile Toggle Button */}
      <button 
        onClick={() => setSidebarOpen(true)}
        className={cn(
          "lg:hidden fixed top-4 left-4 z-30 p-2 bg-black/40 border border-white/10 rounded-lg transition-opacity duration-300",
          sidebarOpen ? "opacity-0 pointer-events-none" : "opacity-100"
        )}
      >
        <Menu className="w-6 h-6" />
      </button>

      {/* Sidebar Mobile Overlay */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 h-dvh overflow-y-auto overscroll-y-contain bg-black/40 border-r border-white/5 backdrop-blur-xl transition-transform duration-300 ease-in-out lg:sticky lg:top-0 lg:translate-x-0",
        sidebarOpen ? "translate-x-0" : "-translate-x-full"
      )} style={{ WebkitOverflowScrolling: "touch", touchAction: "pan-y" }}>
        <div className="flex flex-col min-h-full">
          <div className="p-6 shrink-0 flex items-center justify-between border-b border-white/5">
            <div className="flex items-center gap-3">
              <Logo className="h-10 w-auto" />
              <h1 className="text-lg font-black">Admin</h1>
            </div>
            <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-white/50 hover:text-white">
              <X className="w-6 h-6" />
            </button>
          </div>

          <nav aria-label="Navegação administrativa" className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-1">
            {filteredMenuItems.map((item) => (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  "flex items-center justify-between gap-3 px-4 py-3 rounded-xl transition-all group",
                  location.pathname.replace(/\/$/, "") === item.path
                    ? "bg-[#e8440c] text-white shadow-lg shadow-[#e8440c]/20"
                    : "text-white/60 hover:bg-white/5 hover:text-white"
                )}
              >
                <div className="flex items-center gap-3">
                  <item.icon className={cn("w-5 h-5", location.pathname.replace(/\/$/, "") === item.path ? "text-white" : "text-white/40 group-hover:text-white/80")} />
                  <span className="font-medium">{item.label}</span>
                </div>
              </Link>
            ))}
            <div className="mt-3 border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                aria-label="Sair da conta administrativa"
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl bg-white/5 text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8440c] transition-colors disabled:opacity-60"
              >
                {loggingOut ? <Loader2 className="w-5 h-5 animate-spin" /> : <LogOut className="w-5 h-5 text-[#e8440c]" />}
                <span className="font-semibold">{loggingOut ? "Saindo..." : "Sair da conta"}</span>
              </button>
            </div>
          </nav>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-h-screen flex flex-col min-w-0">
        <div className="w-full max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 pt-20 lg:pt-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
