// components/Map.tsx
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MapView, { Marker, LongPressEvent } from 'react-native-maps';
import { useRouter } from 'expo-router';
import { useDatabase } from '../contexts/DatabaseContext';
import { useLocation } from '../contexts/LocationContext';
import { showError } from '../utils/showError';
import NamePromptModal from './NamePromptModal';

interface PendingCoords {
  latitude: number;
  longitude: number;
}

export default function Map() {
  const router = useRouter();
  const { markers, addMarker } = useDatabase();
  const { errorMsg, isLoading: isLocating } = useLocation();
  const [pendingCoords, setPendingCoords] = useState<PendingCoords | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleLongPress = useCallback((event: LongPressEvent) => {
    const { latitude, longitude } = event.nativeEvent.coordinate;
    setPendingCoords({ latitude, longitude });
  }, []);

  const handleNameSubmit = useCallback(
    async (title: string) => {
      if (!pendingCoords) return;
      setIsSaving(true);
      try {
        await addMarker(
          pendingCoords.latitude,
          pendingCoords.longitude,
          title.trim() || null,
        );
        setPendingCoords(null);
      } catch (e) {
        showError('Не удалось создать маркер', e);
      } finally {
        setIsSaving(false);
      }
    },
    [pendingCoords, addMarker],
  );

  const handleNameCancel = useCallback(() => {
    setPendingCoords(null);
  }, []);

  const handleMarkerPress = useCallback(
    (id: number) => {
      try {
        router.push(`/marker/${id}`);
      } catch (e) {
        showError('Не удалось открыть маркер', e);
      }
    },
    [router],
  );

  const handleOpenSettings = useCallback(() => {
    Linking.openSettings().catch((e) =>
      showError('Не удалось открыть настройки', e),
    );
  }, []);

  return (
    <View style={styles.container}>
      <MapView
        style={styles.map}
        onLongPress={handleLongPress}
        showsUserLocation
        showsMyLocationButton
        onMapReady={() => console.log('[Map] ready')}
        onMapLoaded={() => console.log('[Map] loaded')}
      >
        {markers.map((marker) => (
          <Marker
            key={marker.id}
            coordinate={{
              latitude: marker.latitude,
              longitude: marker.longitude,
            }}
            title={marker.title ?? 'Маркер без названия'}
            onPress={() => handleMarkerPress(marker.id)}
          />
        ))}
      </MapView>

      {errorMsg && (
        <View style={styles.locationBanner}>
          <Text style={styles.locationBannerText} numberOfLines={2}>
            {errorMsg}
          </Text>
          <TouchableOpacity
            style={styles.locationBannerButton}
            onPress={handleOpenSettings}
          >
            <Text style={styles.locationBannerButtonText}>Настройки</Text>
          </TouchableOpacity>
        </View>
      )}

      {!errorMsg && isLocating && (
        <View style={styles.locatingBadge}>
          <ActivityIndicator size="small" color="#1976D2" />
          <Text style={styles.locatingBadgeText}>Определяем местоположение…</Text>
        </View>
      )}

      <NamePromptModal
        visible={pendingCoords !== null}
        title="Название маркера"
        initialValue=""
        onSubmit={handleNameSubmit}
        onCancel={handleNameCancel}
        isSubmitting={isSaving}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  locationBanner: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  locationBannerText: {
    flex: 1,
    fontSize: 13,
    color: '#444',
    marginRight: 8,
  },
  locationBannerButton: {
    backgroundColor: '#1976D2',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  locationBannerButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  locatingBadge: {
    position: 'absolute',
    bottom: 24,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  locatingBadgeText: {
    marginLeft: 8,
    fontSize: 13,
    color: '#444',
  },
});