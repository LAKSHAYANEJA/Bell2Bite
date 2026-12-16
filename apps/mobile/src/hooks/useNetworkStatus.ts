import { useEffect, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';

export function useNetworkStatus() {
  const [isConnected, setIsConnected] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    NetInfo.fetch()
      .then((state) => {
        if (active) {
          setIsConnected(state.isConnected !== false);
        }
      })
      .catch(() => {
        // Keep optimistic connectivity state on NetInfo probe error
      });

    const unsubscribe = NetInfo.addEventListener((state) => {
      if (active) {
        setIsConnected(state.isConnected !== false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return { isConnected };
}
