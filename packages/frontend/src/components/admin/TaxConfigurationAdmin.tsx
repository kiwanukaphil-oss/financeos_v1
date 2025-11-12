// components/admin/TaxConfigurationAdmin.tsx
/**
 * Tax Configuration Administration Module
 * Wrapper component that manages routing between list/detail/form views
 */

import React, { useState } from 'react';
import TaxConfigurationsPage from '../../pages/admin/TaxConfigurations';
import TaxConfigurationForm from '../../pages/admin/TaxConfigurationForm';
import TaxConfigurationDetail from '../../pages/admin/TaxConfigurationDetail';

type View = 'list' | 'detail' | 'edit' | 'new';

interface ViewState {
  view: View;
  configId?: string;
}

export default function TaxConfigurationAdmin() {
  const [viewState, setViewState] = useState<ViewState>({ view: 'list' });

  // Mock navigate function to work within the single-page app structure
  const navigate = (path: string, options?: { state?: any }) => {
    if (path === '/admin/tax-configurations') {
      setViewState({ view: 'list' });
    } else if (path === '/admin/tax-configurations/new') {
      setViewState({ view: 'new' });
    } else if (path.includes('/edit')) {
      const id = path.split('/')[3];
      setViewState({ view: 'edit', configId: id });
    } else {
      // Detail view
      const id = path.split('/')[3];
      setViewState({ view: 'detail', configId: id });
    }
  };

  // Mock useParams hook
  const getParams = () => {
    return { id: viewState.configId };
  };

  // Wrap the page components with the mocked routing
  const renderView = () => {
    // Create a mocked useNavigate hook for child components
    const MockedNavigateProvider = ({ children }: { children: React.ReactNode }) => {
      // Inject navigate and params into window for access by child components
      React.useEffect(() => {
        (window as any).__taxConfigNavigate = navigate;
        (window as any).__taxConfigParams = getParams;
      }, []);

      return <>{children}</>;
    };

    switch (viewState.view) {
      case 'list':
        return (
          <MockedNavigateProvider>
            <TaxConfigurationsPage />
          </MockedNavigateProvider>
        );
      case 'new':
      case 'edit':
        return (
          <MockedNavigateProvider>
            <TaxConfigurationForm />
          </MockedNavigateProvider>
        );
      case 'detail':
        return (
          <MockedNavigateProvider>
            <TaxConfigurationDetail />
          </MockedNavigateProvider>
        );
      default:
        return (
          <MockedNavigateProvider>
            <TaxConfigurationsPage />
          </MockedNavigateProvider>
        );
    }
  };

  return <div className="h-full">{renderView()}</div>;
}
