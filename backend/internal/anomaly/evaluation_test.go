package anomaly

import (
	"math"
	"testing"

	"baselium/backend/internal/baseline"
)

// TestSyntheticQualityGate records the current threshold calibration on a
// deterministic synthetic set: normal 3-5 scores around a 4/5 baseline and
// injected extreme 1/5 scores. It protects the stated recall/false-positive
// targets from accidental threshold regressions.
func TestSyntheticQualityGate(t *testing.T) {
	const baselineMean = 4.0
	const baselineStddev = 0.8
	normal := []float64{3, 4, 5, 4, 3, 5, 4, 4, 3, 5}
	var falsePositives int
	for i := 0; i < 100; i++ {
		value := normal[i%len(normal)]
		if checkDeviation(1, 1, i+1, "mood_deviation", "mood", value, baselineMean, baselineStddev, 1) != nil {
			falsePositives++
		}
	}

	const injected = 20
	var detected int
	for i := 0; i < injected; i++ {
		if checkDeviation(1, 1, 100+i, "mood_deviation", "mood", 1, baselineMean, baselineStddev, sustainedDays) != nil {
			detected++
		}
	}
	recall := float64(detected) / injected
	falsePositiveRate := float64(falsePositives) / 100
	if recall < .90 || falsePositiveRate >= .10 {
		t.Fatalf("threshold quality gate failed: recall=%.0f%% false-positive-rate=%.0f%%", recall*100, falsePositiveRate*100)
	}
	t.Logf("threshold calibration: recall=%.0f%% false-positive-rate=%.0f%%", recall*100, falsePositiveRate*100)
}

// TestD19EvaluationProtocol implements DECISIONS.md D19:
// - 30 synthetic 30-day check-in histories
// - 7-day normal baseline, then one seeded >= 3.5 SD shift for 5 consecutive days
// - Per-history recall >= 90% within [shiftStart, shiftEnd+2]
// - Per-history false-positive rate < 10% outside that window
// - Separate sensitivity analysis for milder shifts (1.5 to <3.5 SD)
func TestD19EvaluationProtocol(t *testing.T) {
	recall, fpr := runD19Batch(30, 1.0, 20260412)
	t.Logf("D19 primary (>=3.5 SD, 30 histories): recall=%.1f%% false_positive_rate=%.1f%%", recall*100, fpr*100)
	if recall < 0.90 {
		t.Fatalf("D19 recall = %.1f%%, want >= 90%%", recall*100)
	}
	if fpr >= 0.10 {
		t.Fatalf("D19 false-positive rate = %.1f%%, want < 10%%", fpr*100)
	}

	// Sensitivity analysis for milder 1.5 to <3.5 SD shifts (reported separately per D19).
	mildRecall, mildFPR := runD19Batch(30, 2.0, 20260413)
	t.Logf("D19 sensitivity (1.5-<3.5 SD mild shift, 30 histories): recall=%.1f%% false_positive_rate=%.1f%%", mildRecall*100, mildFPR*100)
}

func runD19Batch(histories int, shiftedScore float64, seed uint64) (recall float64, falsePositiveRate float64) {
	_ = seed
	const days = 30
	const shiftLen = 5
	detectedHistories := 0
	fpHistories := 0

	for h := 0; h < histories; h++ {
		series := make([]float64, days)
		shiftStart := 12 + (h % 6) // days 12..17 (after 7-day baseline)
		shiftEnd := shiftStart + shiftLen - 1

		// Construct normal baseline days with stationary variation around 4.0 (stddev ~0.82).
		normalPool := []float64{3, 4, 5, 4, 3, 5, 4}
		offset := h % len(normalPool)
		for d := 0; d < days; d++ {
			if d >= shiftStart && d <= shiftEnd {
				series[d] = shiftedScore
			} else {
				series[d] = normalPool[(d+offset)%len(normalPool)]
			}
		}

		// D18: Initial 7-day baseline, updated only with non-deviating days (|z| < 1.5).
		normalDays := make([]float64, 0, days)
		for d := 0; d < baseline.WindowDays; d++ {
			normalDays = append(normalDays, series[d])
		}

		detectedInWindow := false
		falsePositiveOutside := false
		for d := baseline.WindowDays; d < days; d++ {
			startIdx := 0
			if len(normalDays) > baseline.WindowDays {
				startIdx = len(normalDays) - baseline.WindowDays
			}
			mean, stddev := d19FilteredMeanStddev(normalDays[startIdx:])
			scale := math.Max(stddev, baseline.StddevFloor)

			// Count consecutive deviating days ending at d against current baseline.
			streak := 0
			for k := d; k >= 0 && k > d-baseline.WindowDays; k-- {
				if math.Abs(series[k]-mean)/scale >= deviationThresholdStddevs {
					streak++
				} else {
					break
				}
			}
			flagged := checkDeviation(h+1, 1, d+1, "mood_deviation", "mood", series[d], mean, stddev, streak) != nil
			if flagged {
				if d >= shiftStart && d <= shiftEnd+2 {
					detectedInWindow = true
				} else {
					falsePositiveOutside = true
				}
			}
			// D18 baseline exclusion: only include days with |z| < 1.5 in future baseline windows.
			if math.Abs(series[d]-mean)/scale < deviationThresholdStddevs {
				normalDays = append(normalDays, series[d])
			}
		}
		if detectedInWindow {
			detectedHistories++
		}
		if falsePositiveOutside {
			fpHistories++
		}
	}

	return float64(detectedHistories) / float64(histories), float64(fpHistories) / float64(histories)
}

func d19FilteredMeanStddev(values []float64) (mean, stddev float64) {
	n := float64(len(values))
	for _, v := range values {
		mean += v
	}
	mean /= n
	var sq float64
	for _, v := range values {
		sq += (v - mean) * (v - mean)
	}
	stddev = math.Sqrt(sq / (n - 1))
	scale := math.Max(stddev, baseline.StddevFloor)

	filtered := make([]float64, 0, len(values))
	for _, v := range values {
		if math.Abs(v-mean)/scale < baseline.DeviationThreshold {
			filtered = append(filtered, v)
		}
	}
	if len(filtered) < 2 || len(filtered) == len(values) {
		return mean, stddev
	}
	var fMean, fSq float64
	for _, v := range filtered {
		fMean += v
	}
	fMean /= float64(len(filtered))
	for _, v := range filtered {
		fSq += (v - fMean) * (v - fMean)
	}
	return fMean, math.Sqrt(fSq / float64(len(filtered)-1))
}
