package store

import "encoding/json"

// Screenshot is one of the store's screenshots for an app.
type Screenshot struct {
	Thumbnail string `json:"thumbnail"` // about 600 px wide
	Full      string `json:"full"`      // full size
}

// ParseScreenshots reads the "screenshots" list of Steam's appdetails, kept
// as JSON text. Bad JSON or entries without a full-size URL give fewer (or
// no) screenshots, never an error: they are decoration. A missing thumbnail
// falls back to the full-size image.
func ParseScreenshots(raw string) []Screenshot {
	var shots []struct {
		PathThumbnail string `json:"path_thumbnail"`
		PathFull      string `json:"path_full"`
	}
	if err := json.Unmarshal([]byte(raw), &shots); err != nil {
		return nil
	}
	out := make([]Screenshot, 0, len(shots))
	for _, s := range shots {
		if s.PathFull == "" {
			continue
		}
		thumb := s.PathThumbnail
		if thumb == "" {
			thumb = s.PathFull
		}
		out = append(out, Screenshot{Thumbnail: thumb, Full: s.PathFull})
	}
	return out
}
