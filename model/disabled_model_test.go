package model

import (
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestDisabledModelsSkipPriorityBandsWithoutChangingChannelCache(t *testing.T) {
	resetPricingEndpointTestTables(t)
	for id, priority := range []int64{30, 20, 10} {
		channel := Channel{Id: id + 1, Name: "test", Key: "k", Status: common.ChannelStatusEnabled,
			Priority: &priority, Models: "priority-test", Group: "default"}
		require.NoError(t, channel.Insert())
	}
	InitChannelCache()
	for _, id := range []int{1, 2} {
		require.NoError(t, AddDisabledModel("priority-test", id, "test", time.Hour, ""))
		t.Cleanup(func() { require.NoError(t, DeleteDisabledModelByChannelModel(id, "priority-test")) })
	}
	selected, err := GetRandomSatisfiedChannel("default", "priority-test", 0, nil)
	require.NoError(t, err)
	require.NotNil(t, selected)
	assert.Equal(t, 3, selected.Id)
	require.NoError(t, DeleteDisabledModelByChannelModel(1, "priority-test"))
	for retry, want := range []int{1, 3} {
		selected, err = GetRandomSatisfiedChannel("default", "priority-test", retry, nil)
		require.NoError(t, err)
		require.NotNil(t, selected)
		assert.Equal(t, want, selected.Id)
	}
}

func TestListDisabledModelsSortsByModelName(t *testing.T) {
	truncateTables(t)

	records := []DisabledModel{
		{ModelName: "zeta-model", ChannelId: 3, ChannelName: "z-channel", CreatedAt: 1, ExpiresAt: 300},
		{ModelName: "alpha-model", ChannelId: 2, ChannelName: "b-channel", CreatedAt: 2, ExpiresAt: 100},
		{ModelName: "alpha-model", ChannelId: 1, ChannelName: "a-channel", CreatedAt: 3, ExpiresAt: 200},
	}
	require.NoError(t, DB.Create(&records).Error)

	got, total, err := ListDisabledModels(0, 20, DisabledModelFilter{})

	require.NoError(t, err)
	require.EqualValues(t, len(records), total)
	require.Equal(t, []DisabledModel{
		records[2],
		records[1],
		records[0],
	}, got)
}
