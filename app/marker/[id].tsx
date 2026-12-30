// app/marker/[id].tsx
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useDatabase } from '../../contexts/DatabaseContext';
import { showError } from '../../utils/showError';
import { ImageTile, EmptyImages } from '../../components/ImageList';
import NamePromptModal from '../../components/NamePromptModal';
import type { MarkerImage } from '../../types';

export default function MarkerDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const {
    getMarkerById,
    addImage,
    deleteImage,
    renameMarker,
    deleteMarker,
    getMarkerImages,
  } = useDatabase();

  const markerId = id ? Number(id) : NaN;
  const marker = Number.isFinite(markerId) ? getMarkerById(markerId) : undefined;

  const [images, setImages] = useState<MarkerImage[]>([]);
  const [isLoadingImages, setIsLoadingImages] = useState(true);
  const [isPicking, setIsPicking] = useState(false);
  const [isRenameOpen, setIsRenameOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadImages = useCallback(async () => {
    if (!Number.isFinite(markerId)) return;
    try {
      setIsLoadingImages(true);
      const rows = await getMarkerImages(markerId);
      setImages(rows);
    } catch (e) {
      showError('Не удалось загрузить изображения', e);
    } finally {
      setIsLoadingImages(false);
    }
  }, [markerId, getMarkerImages]);

  useEffect(() => {
    loadImages();
  }, [loadImages]);

  const handleGoBack = useCallback(() => {
    try {
      router.back();
    } catch (e) {
      showError('Не удалось вернуться к карте', e);
    }
  }, [router]);

  const handleAddImage = useCallback(async () => {
    if (!marker) return;
    setIsPicking(true);
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        showError(
          'Нет доступа к галерее. Разрешите доступ в настройках приложения.',
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.8,
      });

      if (result.canceled) return;

      const asset = result.assets[0];
      if (!asset?.uri) {
        showError('Не удалось получить изображение');
        return;
      }

      await addImage(marker.id, asset.uri);
      await loadImages();
    } catch (e) {
      showError('Не удалось добавить изображение', e);
    } finally {
      setIsPicking(false);
    }
  }, [marker, addImage, loadImages]);

  const handleRemoveImage = useCallback(
    async (imageId: number) => {
      try {
        await deleteImage(imageId);
        await loadImages();
      } catch (e) {
        showError('Не удалось удалить изображение', e);
      }
    },
    [deleteImage, loadImages],
  );

  const handleRenameSubmit = useCallback(
    async (title: string) => {
      if (!marker) return;
      setIsRenaming(true);
      try {
        await renameMarker(marker.id, title.trim() || null);
      } catch (e) {
        showError('Не удалось переименовать маркер', e);
      } finally {
        setIsRenaming(false);
        setIsRenameOpen(false);
      }
    },
    [marker, renameMarker],
  );

  const handleDeleteMarker = useCallback(() => {
    if (!marker) return;
    Alert.alert(
      'Удалить маркер?',
      `Маркер «${marker.title ?? 'без названия'}» и все его изображения будут удалены.`,
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: async () => {
            setIsDeleting(true);
            try {
              await deleteMarker(marker.id);
              router.back();
            } catch (e) {
              showError('Не удалось удалить маркер', e);
            } finally {
              setIsDeleting(false);
            }
          },
        },
      ],
    );
  }, [marker, deleteMarker, router]);

  if (!marker) {
    return (
      <View style={styles.centered}>
        <Text style={styles.notFoundTitle}>Маркер не найден</Text>
        <Text style={styles.notFoundText}>
          Возможно, он был удалён или приложение было перезапущено.
        </Text>
        <TouchableOpacity style={styles.button} onPress={handleGoBack}>
          <Text style={styles.buttonText}>Назад к карте</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={images}
        keyExtractor={(item) => String(item.id)}
        numColumns={2}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <>
            <View style={styles.infoCard}>
              <View style={styles.titleRow}>
                <Text style={styles.title} numberOfLines={2}>
                  {marker.title ?? 'Маркер без названия'}
                </Text>
                <TouchableOpacity
                  style={styles.renameButton}
                  onPress={() => setIsRenameOpen(true)}
                  accessibilityLabel="Переименовать маркер"
                  disabled={isRenaming || isDeleting}
                >
                  <Text style={styles.renameButtonText}>✏️</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.coords}>
                Широта: {marker.latitude.toFixed(6)}
              </Text>
              <Text style={styles.coords}>
                Долгота: {marker.longitude.toFixed(6)}
              </Text>
              <Text style={styles.imagesCount}>
                Изображений: {images.length}
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.addButton, isPicking && styles.addButtonDisabled]}
              onPress={handleAddImage}
              disabled={isPicking || isDeleting}
              accessibilityLabel="Добавить изображение"
            >
              {isPicking ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.addButtonText}>+ Добавить изображение</Text>
              )}
            </TouchableOpacity>
          </>
        }
        ListEmptyComponent={
          isLoadingImages ? (
            <View style={styles.imagesLoader}>
              <ActivityIndicator color="#1976D2" />
            </View>
          ) : (
            <EmptyImages />
          )
        }
        renderItem={({ item }) => (
          <ImageTile image={item} onRemove={handleRemoveImage} />
        )}
        ListFooterComponent={
          <TouchableOpacity
            style={[styles.deleteButton, isDeleting && styles.deleteButtonDisabled]}
            onPress={handleDeleteMarker}
            disabled={isDeleting}
            accessibilityLabel="Удалить маркер"
          >
            {isDeleting ? (
              <ActivityIndicator color="#d32f2f" />
            ) : (
              <Text style={styles.deleteButtonText}>Удалить маркер</Text>
            )}
          </TouchableOpacity>
        }
      />

      <NamePromptModal
        visible={isRenameOpen}
        title="Название маркера"
        initialValue={marker.title ?? ''}
        onSubmit={handleRenameSubmit}
        onCancel={() => {
          if (isRenaming) return;
          setIsRenameOpen(false);
        }}
        isSubmitting={isRenaming}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  content: {
    padding: 16,
  },
  row: {
    justifyContent: 'space-between',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#f5f5f5',
  },
  notFoundTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  notFoundText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 24,
  },
  infoCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  title: {
    flex: 1,
    fontSize: 18,
    fontWeight: 'bold',
    marginRight: 8,
  },
  renameButton: {
    padding: 4,
  },
  renameButtonText: {
    fontSize: 18,
  },
  coords: {
    fontSize: 14,
    color: '#444',
    marginBottom: 2,
  },
  imagesCount: {
    fontSize: 14,
    color: '#1976D2',
    marginTop: 8,
    fontWeight: '600',
  },
  addButton: {
    backgroundColor: '#1976D2',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 16,
  },
  addButtonDisabled: {
    opacity: 0.6,
  },
  addButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  button: {
    backgroundColor: '#1976D2',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  imagesLoader: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  deleteButton: {
    marginTop: 16,
    marginBottom: 8,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#d32f2f',
    backgroundColor: '#fff',
  },
  deleteButtonDisabled: {
    opacity: 0.6,
  },
  deleteButtonText: {
    color: '#d32f2f',
    fontSize: 16,
    fontWeight: '600',
  },
});