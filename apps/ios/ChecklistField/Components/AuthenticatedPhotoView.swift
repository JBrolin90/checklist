import SwiftUI
import UIKit

/// Fetches and renders authenticated immutable JPEG exception photos via `APIClient`
/// without exposing bearer tokens in image URLs.
struct AuthenticatedPhotoStrip: View {
    @Environment(LocalizationStore.self) private var l10n
    let api: APIClient
    let jobId: String
    let photos: [JobPhotoDto]

    @State private var selectedPhoto: IdentifiableUIImage?

    var body: some View {
        VStack(alignment: .leading, spacing: DesignTokens.Spacing.s2) {
            Text("\(l10n.t("customer.exceptionPhotos")) (\(photos.count))")
                .font(.headline)
                .foregroundStyle(DesignTokens.Colors.adaptiveTextPrimary)

            if photos.isEmpty {
                Text(l10n.t("common.empty"))
                    .font(.subheadline)
                    .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
            } else {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: DesignTokens.Spacing.s2) {
                        ForEach(photos) { photo in
                            AuthenticatedPhotoThumbnail(api: api, jobId: jobId, photoId: photo.id) { image in
                                selectedPhoto = IdentifiableUIImage(id: photo.id, image: image)
                            }
                        }
                    }
                }
            }
        }
        .contentCard()
        .sheet(item: $selectedPhoto) { item in
            NavigationStack {
                ZStack {
                    DesignTokens.Colors.textPrimary.ignoresSafeArea()
                    Image(uiImage: item.image)
                        .resizable()
                        .scaledToFit()
                        .padding()
                }
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button(l10n.t("common.close")) {
                            selectedPhoto = nil
                        }
                        .buttonStyle(.glass)
                    }
                }
            }
        }
    }
}

private struct IdentifiableUIImage: Identifiable {
    let id: String
    let image: UIImage
}

private struct AuthenticatedPhotoThumbnail: View {
    let api: APIClient
    let jobId: String
    let photoId: String
    let onTap: (UIImage) -> Void

    @State private var image: UIImage?
    @State private var failed = false

    var body: some View {
        Group {
            if let image {
                Button {
                    onTap(image)
                } label: {
                    Image(uiImage: image)
                        .resizable()
                        .scaledToFill()
                        .frame(width: 96, height: 96)
                        .clipShape(RoundedRectangle(cornerRadius: DesignTokens.Radii.md, style: .continuous))
                }
                .buttonStyle(.plain)
            } else if failed {
                RoundedRectangle(cornerRadius: DesignTokens.Radii.md, style: .continuous)
                    .fill(DesignTokens.Colors.adaptiveSurfaceSubtle)
                    .frame(width: 96, height: 96)
                    .overlay(Image(systemName: "photo.badge.exclamationmark").foregroundStyle(DesignTokens.Colors.adaptiveTextMuted))
            } else {
                RoundedRectangle(cornerRadius: DesignTokens.Radii.md, style: .continuous)
                    .fill(DesignTokens.Colors.adaptiveSurfaceSubtle)
                    .frame(width: 96, height: 96)
                    .overlay(ProgressView())
            }
        }
        .task(id: photoId) {
            do {
                let data = try await api.fetchPhotoData(jobId: jobId, photoId: photoId)
                image = UIImage(data: data)
                failed = (image == nil)
            } catch {
                failed = true
            }
        }
    }
}
