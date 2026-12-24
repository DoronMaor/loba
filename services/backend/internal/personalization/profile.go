package personalization

// Defaults used when personalization is disabled (the default) or lacks sufficient samples.
const (
	DefaultWalkingSpeedMPS     = 1.25
	DefaultBuildingExitSeconds = 90
)

// Profile holds consented aggregate estimates without storing raw location trails.
type Profile struct {
	ConsentEnabled      bool    `json:"consentEnabled"`
	WalkingSpeedMPS     float64 `json:"walkingSpeedMps"`
	BuildingExitSeconds int     `json:"buildingExitSeconds"`
	SampleCount         int     `json:"sampleCount"`
}

func DefaultProfile() Profile {
	return Profile{
		ConsentEnabled:      false,
		WalkingSpeedMPS:     DefaultWalkingSpeedMPS,
		BuildingExitSeconds: DefaultBuildingExitSeconds,
		SampleCount:         0,
	}
}
