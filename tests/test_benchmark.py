import numpy as np

from training.compare import logits, rotate, stats


def test_inference_uses_relu_only_for_hidden_layers():
    linear = dict(w=np.eye(2), b=np.array([1, 0]))
    neural = dict(**linear, v=np.ones((2, 1)), c=np.array([2]))
    x = np.array([-4, 1])
    np.testing.assert_array_equal(logits(x, linear), [-3, 1])
    np.testing.assert_array_equal(logits(x, neural), [3])


def test_category_accuracy_distinguishes_abstention_and_kind():
    scores = np.zeros((3, 10))
    scores[0, [0, 2]] = 10  # unsure about subtype but both are tops
    scores[1, 1] = 10  # confident but wrong
    expected = np.array([2, 8, 0])
    assert stats(scores, expected, True) == {
        "n": 3,
        "correct_category": 2,
        "correct_kind": 1,
        "accepted": 2,
        "correct_accepted": 1,
    }
    assert "accepted" not in stats(scores, expected, False)


def test_rotation_keeps_input_range_and_preserves_original():
    row = np.eye(24, dtype="float32").ravel()
    rotated = rotate(row, 15)
    assert rotated.shape == row.shape and 0 <= rotated.min() < rotated.max() <= 1
    assert not np.array_equal(row, rotated)
    np.testing.assert_array_equal(row, rotate(row, 0))
